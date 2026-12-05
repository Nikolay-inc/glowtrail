// npm run android:check — проверка Android-проекта перед загрузкой в Google Play (как ios:check): targetSdk и
// compileSdk 36, категория «игра», портрет, predictive back, разрешения (AD_ID, POST_NOTIFICATIONS, без точных
// будильников), версия и номер сборки, подпись upload key (вне git), ID приложения AdMob и боевые блоки (обязательны при VITE_ADMOB_TEST=0),
// RevenueCat goog_… без ключа test_… (окружение и бандл), BILLING в манифесте, google-services.json (Firebase), DSN Sentry, монохромная иконка и значок
// уведомления, выравнивание нативных библиотек под 16 КБ (в собранном AAB; в APK — ещё zipalign -c -P 16).

import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from 'vite';
import { buildTools, sdkRoot } from './android-env';
import { sentryEnvProblems, trackedTokenFiles } from './sentry-checks';
import {
  admobAndroidProblems,
  billingPermissionProblems,
  bundleMetadataProblems,
  elfHasSymbols,
  elfLoadAlign,
  googleServicesProblems,
  gradleExt,
  manifestProblems,
  mergedManifestProblems,
  MIN_SDK,
  misaligned16k,
  revenueCatAndroidProblems,
} from './android-checks';

const errors: string[] = [];
const ok = (cond: boolean, msg: string) => (cond ? console.log(`✓ ${msg}`) : errors.push(msg));
const list = (problems: string[], msg: string) => ok(problems.length === 0, `${msg}${problems.length ? `: ${problems.join('; ')}` : ''}`);
const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : '');

const pkg = JSON.parse(read('package.json')) as { version: string };
const build = existsSync('app-build.json') ? (JSON.parse(read('app-build.json')) as { build: number }).build : 0;
const vars = read('android/variables.gradle');
const appGradle = read('android/app/build.gradle');
const rootGradle = read('android/build.gradle');

// Требования Google Play 2026.
ok(gradleExt(vars, 'targetSdkVersion') === '36', `targetSdk 36 (сейчас ${gradleExt(vars, 'targetSdkVersion')})`);
ok(gradleExt(vars, 'compileSdkVersion') === '36', `compileSdk 36 (сейчас ${gradleExt(vars, 'compileSdkVersion')})`);
const minSdk = Number(gradleExt(vars, 'minSdkVersion'));
ok(minSdk >= MIN_SDK, `minSdk ${minSdk} (Play требует ${MIN_SDK}+ для автоматической защиты)`);
const agp = /com\.android\.tools\.build:gradle:(\d+)\.(\d+)/.exec(rootGradle);
ok(!!agp && (Number(agp[1]) > 8 || (Number(agp[1]) === 8 && Number(agp[2]) >= 9)), `Android Gradle Plugin ${agp ? `${agp[1]}.${agp[2]}` : '?'} (нужен 8.9+ для SDK 36 и 16 КБ)`);
list(manifestProblems(read('android/app/src/main/AndroidManifest.xml')), 'манифест: категория «игра», портрет, predictive back, разрешения');

// Версия: общая с iOS. Gradle читает их сам (app/build.gradle → package.json, app-build.json).
ok(appGradle.includes("'package.json'") && appGradle.includes("'app-build.json'") && build > 0, `versionName ${pkg.version}, versionCode ${build} (как у iOS)`);
const cap = read('capacitor.config.ts');
ok(cap.includes("appId: 'com.severgames.glowtrail'") && /applicationId "com\.severgames\.glowtrail"/.test(appGradle), 'applicationId com.severgames.glowtrail');
ok(/<string name="app_name">Glowtrail<\/string>/.test(read('android/app/src/main/res/values/strings.xml')), 'имя под иконкой: Glowtrail');

// Иконка, заставка, уведомления.
ok(/<monochrome>/.test(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')) && existsSync('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_monochrome.png'), 'адаптивная иконка с монохромным слоем (тематические значки)');
ok(existsSync('android/app/src/main/res/drawable-xxxhdpi/ic_stat_glowtrail.png'), 'значок уведомления ic_stat_glowtrail');
ok(/windowSplashScreenAnimatedIcon/.test(read('android/app/src/main/res/values/styles.xml')), 'заставка SplashScreen API');

// Подпись: upload key вне git.
const ignored = (p: string) => {
  try {
    execSync(`git check-ignore -q ${p}`);
    return true;
  } catch {
    return false;
  }
};
const props = read('android/keystore.properties');
const storeFile = /^storeFile=(.+)$/m.exec(props)?.[1]?.trim() ?? '';
ok(!!props && !!storeFile && existsSync(join('android', storeFile)), 'upload key: android/keystore.properties и keystore');
ok(ignored('android/keystore.properties') && (!storeFile || ignored(join('android', storeFile))), 'keystore и keystore.properties в .gitignore');

// Реклама, покупки, аналитика, ошибки.
const env = { ...loadEnv('app', process.cwd(), ''), ...process.env } as Record<string, string | undefined>;
list(admobAndroidProblems(env), 'AdMob Android: APPLICATION_ID и боевые блоки');
console.log((env.VITE_ADMOB_TEST ?? '').trim() === '0' ? '  реклама: боевые блоки (VITE_ADMOB_TEST=0, продакшен)' : '  реклама: тестовый режим (debug, закрытый тест; для продакшена — VITE_ADMOB_TEST=0)');
const assets = 'android/app/src/main/assets/public/assets';
const bundle = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => read(join(assets, f))).join('\n') : undefined;
list(revenueCatAndroidProblems(env, bundle), `ключ RevenueCat Android (goog_…, без test_…${bundle === undefined ? '' : ', бандл собран с ключом'})`);
list(googleServicesProblems(existsSync('android/app/google-services.json') ? read('android/app/google-services.json') : null), 'google-services.json (Firebase)');
ok(ignored('android/app/google-services.json'), 'google-services.json в .gitignore');
list(sentryEnvProblems(env), 'Sentry: DSN и окружение (VITE_SENTRY_ENV)');
const leaks = trackedTokenFiles();
ok(leaks.length === 0, `токен Sentry не в git${leaks.length ? ` (${leaks.join(', ')})` : ''}`);

const ndk = gradleExt(read('android/variables.gradle'), 'ndkVersion');
ok(!!ndk && existsSync(join(sdkRoot(), 'ndk', ndk)), `NDK ${ndk || '?'} установлен (символы нативных библиотек в AAB)`);

// Собранный AAB: манифест, 16 КБ, символы и mapping.
const aab = 'android/app/build/outputs/bundle/release/app-release.aab';
if (!existsSync(aab)) errors.push('нет собранного AAB — npm run android:bundle');
else {
  const entries = execFileSync('unzip', ['-Z1', aab]).toString().split('\n');
  const libs: Record<string, number | null> = {};
  for (const e of entries.filter((x) => /^base\/lib\/[^/]+\/[^/]+\.so$/.test(x))) libs[e] = elfLoadAlign(execFileSync('unzip', ['-p', aab, e], { maxBuffer: 256 << 20 }));
  const n64 = Object.values(libs).filter((a) => a !== null).length;
  list(misaligned16k(libs), `нативные библиотеки выровнены под 16 КБ (64-битных: ${n64})`);
  console.log(`  библиотеки: ${[...new Set(Object.keys(libs).map((p) => p.split('/').pop()))].join(', ') || 'нет'}`);
  const merged = 'android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml';
  if (existsSync(merged)) {
    list(mergedManifestProblems(read(merged)), 'собранный манифест: minSdk 24+, targetSdk 36, «игра», без точных будильников');
    list(billingPermissionProblems(read(merged)), 'собранный манифест: разрешение BILLING (покупки Google Play)');
  }
  const signed = /META-INF\/[^/\n]+\.(RSA|DSA|EC)$/m.test(entries.join('\n'));
  ok(signed, 'AAB подписан (upload key)');
  const minify = /release\s*\{[^}]*minifyEnabled\s+true/.test(read('android/app/build.gradle'));
  // Библиотеки, пришедшие из SDK уже без символов (Sentry): AGP пропускает их («already been stripped»), Play
  // предупреждает в консоли — решено оставить предупреждение (символов взять неоткуда).
  const mergedLibs = 'android/app/build/intermediates/merged_native_libs/release/mergeReleaseNativeLibs/out/lib';
  const prestripped = existsSync(mergedLibs)
    ? readdirSync(mergedLibs).flatMap((abi) => readdirSync(join(mergedLibs, abi)).filter((f) => f.endsWith('.so')).map((f) => `${abi}/${f}`)).filter((l) => elfHasSymbols(readFileSync(join(mergedLibs, l))) === false)
    : [];
  if (prestripped.length) console.log(`  ⚠ без символов из SDK (Play предупредит, не ошибка): ${[...new Set(prestripped.map((l) => l.split('/')[1]))].join(', ')}`);
  list(bundleMetadataProblems(entries, minify, prestripped), `в AAB символы нативных библиотек${minify ? ' и mapping R8' : ''} (Play Console: читаемые сбои и ANR)`);
}
const apk = 'android/app/build/outputs/apk/release/app-release.apk';
const zipalign = join(buildTools(), 'zipalign');
if (existsSync(apk) && existsSync(zipalign)) {
  let aligned = true;
  try {
    execFileSync(zipalign, ['-c', '-P', '16', '-v', '4', apk], { stdio: 'pipe' });
  } catch {
    aligned = false;
  }
  ok(aligned, 'release APK: zipalign -c -P 16 (16 КБ)');
}

if (errors.length) {
  console.error(`\n✗ Не готово:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\nAAB готов к загрузке в Google Play ✓');
