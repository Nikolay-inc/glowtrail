// Проверки Android-сборки для npm run android:check — чистые функции (тест tests/android.test.ts).

export type AppEnv = Record<string, string | undefined>;

const GOOGLE_TEST_PUBLISHER = 'ca-app-pub-3940256099942544';
const TEST_KEY_IN_JS = /["'`]test_[A-Za-z0-9]{16,}["'`]/;

/**
 * Наименьшее выравнивание сегментов LOAD нативной библиотеки (ELF). Google Play с ноября 2025 требует для 64-битных
 * библиотек (arm64-v8a, x86_64) 16 КБ (16384): устройства Android 15+ со страницами 16 КБ иначе не загрузят .so.
 * null — не ELF или 32-битная библиотека (к ним требование не относится).
 */
export function elfLoadAlign(buf: Uint8Array): number | null {
  if (buf.length < 64 || buf[0] !== 0x7f || buf[1] !== 0x45 || buf[2] !== 0x4c || buf[3] !== 0x46) return null;
  if (buf[4] !== 2) return null; // ELFCLASS64
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const le = buf[5] === 1;
  const phoff = Number(view.getBigUint64(0x20, le));
  const phentsize = view.getUint16(0x36, le);
  const phnum = view.getUint16(0x38, le);
  let min = Infinity;
  for (let i = 0; i < phnum; i++) {
    const at = phoff + i * phentsize;
    if (at + 0x38 > buf.length) break;
    if (view.getUint32(at, le) !== 1) continue; // PT_LOAD
    min = Math.min(min, Number(view.getBigUint64(at + 0x30, le)));
  }
  return Number.isFinite(min) ? min : null;
}

/**
 * Есть ли в ELF-библиотеке таблица символов или отладочная информация (.symtab / .debug_*) — из чего AGP может вынуть
 * символы для Play (debugSymbolLevel). Библиотеки сторонних SDK (Sentry) приходят уже без них. null — не ELF.
 */
export function elfHasSymbols(buf: Uint8Array): boolean | null {
  if (buf.length < 52 || buf[0] !== 0x7f || buf[1] !== 0x45 || buf[2] !== 0x4c || buf[3] !== 0x46) return null;
  const is64 = buf[4] === 2;
  const le = buf[5] === 1;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const shoff = is64 ? Number(view.getBigUint64(0x28, le)) : view.getUint32(0x20, le);
  const shentsize = view.getUint16(is64 ? 0x3a : 0x2e, le);
  const shnum = view.getUint16(is64 ? 0x3c : 0x30, le);
  const shstrndx = view.getUint16(is64 ? 0x3e : 0x32, le);
  if (!shoff || shstrndx >= shnum || shoff + shnum * shentsize > buf.length) return false;
  const offOf = (i: number) => {
    const at = shoff + i * shentsize;
    return is64 ? Number(view.getBigUint64(at + 0x18, le)) : view.getUint32(at + 0x10, le);
  };
  const strtab = offOf(shstrndx);
  const nameAt = (i: number) => {
    let at = strtab + view.getUint32(shoff + i * shentsize, le);
    let s = '';
    while (at < buf.length && buf[at] !== 0 && s.length < 64) s += String.fromCharCode(buf[at++]);
    return s;
  };
  for (let i = 0; i < shnum; i++) {
    const n = nameAt(i);
    if (n === '.symtab' || n.startsWith('.debug_')) return true;
  }
  return false;
}

/** Библиотеки (путь → выравнивание), не выровненные под 16 КБ. */
export function misaligned16k(libs: Record<string, number | null>): string[] {
  return Object.entries(libs)
    .filter(([, a]) => a !== null && a < 16384)
    .map(([p, a]) => `${p} (${a} Б)`);
}

/** Манифест приложения (src/main/AndroidManifest.xml): категория «игра», портрет, predictive back, разрешения. */
export function manifestProblems(xml: string): string[] {
  const out: string[] = [];
  if (!/android:appCategory="game"/.test(xml)) out.push('android:appCategory="game" в <application> (Android 16 не поворачивает игры на планшетах)');
  if (!/android:screenOrientation="portrait"/.test(xml)) out.push('портретная ориентация (android:screenOrientation="portrait")');
  if (!/android:enableOnBackInvokedCallback="true"/.test(xml)) out.push('predictive back (android:enableOnBackInvokedCallback="true")');
  if (!/com\.google\.android\.gms\.permission\.AD_ID/.test(xml)) out.push('разрешение com.google.android.gms.permission.AD_ID (реклама AdMob)');
  if (!/android\.permission\.POST_NOTIFICATIONS/.test(xml)) out.push('разрешение POST_NOTIFICATIONS (напоминание о тропе, Android 13+)');
  if (/SCHEDULE_EXACT_ALARM"(?![^>]*tools:node="remove")/.test(xml) || /USE_EXACT_ALARM"(?![^>]*tools:node="remove")/.test(xml))
    out.push('точные будильники не нужны — убрать SCHEDULE_EXACT_ALARM / USE_EXACT_ALARM');
  if (!/com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="\$\{admobAppId\}"/.test(xml)) out.push('meta-data APPLICATION_ID AdMob — из ${admobAppId} (app/build.gradle)');
  return out;
}

/** Собранный (merged) манифест: в итоговом приложении нет точных будильников, targetSdk 36 и категория «игра». */
/** Минимальный SDK: Google Play (автоматическая защита) не принимает наборы с minSdk ниже 24. */
export const MIN_SDK = 24;

export function mergedManifestProblems(xml: string): string[] {
  const out: string[] = [];
  const min = /android:minSdkVersion="(\d+)"/.exec(xml);
  if (min && Number(min[1]) < MIN_SDK) out.push(`в собранном манифесте minSdkVersion ${min[1]} (Play требует ${MIN_SDK}+)`);
  if (/android\.permission\.(SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM)/.test(xml)) out.push('в собранном манифесте есть разрешение на точные будильники');
  if (!/android:targetSdkVersion="36"/.test(xml)) out.push('в собранном манифесте targetSdkVersion не 36');
  if (!/android:appCategory="game"/.test(xml)) out.push('в собранном манифесте нет appCategory="game"');
  return out;
}

/**
 * AdMob Android: ID приложения ADMOB_ANDROID_APP_ID (в манифест) — всегда боевой. Блоки VITE_ADMOB_ANDROID_REWARDED /
 * _INTERSTITIAL — боевые (не тестовые Google); в сборке для продакшена (VITE_ADMOB_TEST=0) без них — ошибка.
 * Тестовый режим (debug, закрытый тест) — не ошибка: в игре тогда тестовые блоки Google.
 */
export function admobAndroidProblems(env: AppEnv): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const out: string[] = [];
  const app = v('ADMOB_ANDROID_APP_ID');
  if (!/^ca-app-pub-\d+~\d+$/.test(app) || app.startsWith(GOOGLE_TEST_PUBLISHER)) out.push('ADMOB_ANDROID_APP_ID — боевой ID приложения AdMob (ca-app-pub-…~…; сейчас ' + (app ? 'тестовый Google' : 'пусто') + ')');
  const prod = v('VITE_ADMOB_TEST') === '0';
  for (const k of ['VITE_ADMOB_ANDROID_REWARDED', 'VITE_ADMOB_ANDROID_INTERSTITIAL']) {
    const id = v(k);
    const real = /^ca-app-pub-\d+\/\d+$/.test(id) && !id.startsWith(GOOGLE_TEST_PUBLISHER);
    if (!real && (prod || id)) out.push(`${k} — боевой блок (ca-app-pub-…/…; сейчас ${id ? 'тестовый Google или не тот формат' : 'пусто'})${prod ? ' — обязателен при VITE_ADMOB_TEST=0' : ''}`);
  }
  return out;
}

/**
 * RevenueCat Android (AAB для Google Play — всегда release): публичный ключ goog_…; ключа Test Store (test_…) нет ни
 * в окружении (VITE_RC_TEST_STORE=1, VITE_REVENUECAT_ANDROID_TEST_KEY — только для debug), ни в бандле; бандл из
 * android/app/src/main/assets/public (если есть) собран с ключом goog_….
 */
export function revenueCatAndroidProblems(env: AppEnv, bundle?: string): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const key = v('VITE_REVENUECAT_ANDROID_KEY');
  const out: string[] = [];
  if (!/^goog_[A-Za-z0-9]+$/.test(key)) out.push(`VITE_REVENUECAT_ANDROID_KEY — нужен публичный ключ goog_… (сейчас ${key ? `${key.slice(0, 5)}…` : 'пусто'})`);
  if (v('VITE_RC_TEST_STORE') === '1') out.push('release-сборка с VITE_RC_TEST_STORE=1 (Test Store RevenueCat — только debug) — убрать');
  if (v('VITE_REVENUECAT_ANDROID_TEST_KEY')) out.push('release-сборка с ключом Test Store VITE_REVENUECAT_ANDROID_TEST_KEY — убрать');
  if (bundle && TEST_KEY_IN_JS.test(bundle)) out.push('в android/app/src/main/assets/public попал ключ Test Store RevenueCat (test_…) — пересобрать без него');
  if (bundle !== undefined && key.startsWith('goog_') && !bundle.includes(key)) out.push('android/app/src/main/assets/public собрана без ключа RevenueCat — npm run build:app && npx cap sync android');
  return out;
}

/** Разрешение com.android.vending.BILLING в собранном манифесте: без него Play Console не даст завести товары. */
export function billingPermissionProblems(xml: string): string[] {
  return /android:name="com\.android\.vending\.BILLING"/.test(xml) ? [] : ['в собранном манифесте нет com.android.vending.BILLING (Google Play Billing из RevenueCat)'];
}

/** google-services.json: есть клиент с package_name приложения (иначе плагин google-services упадёт при сборке). */
export function googleServicesProblems(json: string | null, appId = 'com.severgames.glowtrail'): string[] {
  if (json === null) return ['android/app/google-services.json — скачать в Firebase (Project settings → Android app) и положить в android/app'];
  try {
    const d = JSON.parse(json) as { client?: { client_info?: { android_client_info?: { package_name?: string } } }[] };
    const ok = (d.client ?? []).some((c) => c.client_info?.android_client_info?.package_name === appId);
    return ok ? [] : [`google-services.json без приложения ${appId}`];
  } catch {
    return ['google-services.json — не JSON'];
  }
}

/** Значение ext из android/variables.gradle (minSdkVersion = 24). */
export function gradleExt(src: string, key: string): string {
  return new RegExp(`${key}\\s*=\\s*['"]?([^'"\\s]+)`).exec(src)?.[1] ?? '';
}

/**
 * Метаданные AAB для Play Console: таблицы символов нативных библиотек (debugSymbolLevel 'SYMBOL_TABLE' — читаемые
 * сбои и ANR) для каждой ABI с .so и mapping R8 (minifyEnabled — расшифровка Java/Kotlin-стеков).
 */
export function bundleMetadataProblems(entries: string[], minify: boolean, prestripped: string[] = []): string[] {
  const out: string[] = [];
  const skip = new Set(prestripped);
  // Библиотеки, которые пришли уже без символов (`<abi>/<имя>.so`, Sentry), не в счёт: вынуть из них нечего —
  // Play про них предупредит, это не ошибка сборки.
  const libs = entries.map((e) => /^base\/lib\/([^/]+\/[^/]+\.so)$/.exec(e)?.[1]).filter((l): l is string => !!l && !skip.has(l));
  const noSym = libs.filter((l) => !entries.includes(`BUNDLE-METADATA/com.android.tools.build.debugsymbols/${l}.sym`));
  if (noSym.length) out.push(`нет символов нативных библиотек (${noSym.join(', ')}) — нужен NDK (ndkVersion в android/variables.gradle)`);
  if (minify && !entries.includes('BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map')) out.push('нет mapping R8 (proguard.map)');
  return out;
}
