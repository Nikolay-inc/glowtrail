// npm run ios:check — проверка iOS-проекта перед архивом для TestFlight: версия и номер сборки, команда и Bundle ID,
// имя под иконкой,
// автоматическая подпись, privacy manifest в ресурсах, ITSAppUsesNonExemptEncryption, иконка 1024×1024 без
// прозрачности, адрес для отзывов задан, Firebase (GoogleService-Info.plist) и Sentry (DSN) подключены,
// сценовый жизненный цикл (UIScene) и запуск Release на чистых симуляторах iPad и iPhone (scripts/launch-check.ts;
// пропустить — npm run ios:check -- --no-launch).

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { iosLaunchCheck, sceneLifecycleProblems } from './launch-check';
import { revenueCatProblems } from './revenuecat-check';
import { sentryEnvProblems, trackedTokenFiles } from './sentry-checks';
import { IOS_LANGS } from '../src/monetization/iosStrings';

const errors: string[] = [];
const ok = (cond: boolean, msg: string) => (cond ? console.log(`✓ ${msg}`) : errors.push(msg));

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const build = existsSync('app-build.json') ? (JSON.parse(readFileSync('app-build.json', 'utf8')) as { build: number }).build : 0;
const pbx = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
ok(pbx.includes(`MARKETING_VERSION = ${pkg.version};`), `версия ${pkg.version}`);
ok(build > 0 && pbx.includes(`CURRENT_PROJECT_VERSION = ${build};`), `номер сборки ${build}`);
ok(/DEVELOPMENT_TEAM = [A-Z0-9]{10};/.test(pbx), 'команда разработчика (Team ID)');
ok(pbx.includes('CODE_SIGN_STYLE = Automatic;'), 'автоматическая подпись');
ok(pbx.includes('PRODUCT_BUNDLE_IDENTIFIER = com.severgames.glowtrail;'), 'Bundle ID com.severgames.glowtrail');
ok(pbx.includes('PrivacyInfo.xcprivacy in Resources') && existsSync('ios/App/App/PrivacyInfo.xcprivacy'), 'PrivacyInfo.xcprivacy в ресурсах');
// ITMS-91064 (отказ сборки 43): NSPrivacyTracking = true допустим только с непустым NSPrivacyTrackingDomains.
{
  const pm = existsSync('ios/App/App/PrivacyInfo.xcprivacy') ? readFileSync('ios/App/App/PrivacyInfo.xcprivacy', 'utf8') : '';
  const tracking = /<key>NSPrivacyTracking<\/key>\s*<true\/>/.test(pm);
  const domains = /<key>NSPrivacyTrackingDomains<\/key>\s*<array>\s*<string>/.test(pm);
  ok(!tracking || domains, 'PrivacyInfo: NSPrivacyTracking = true только вместе с NSPrivacyTrackingDomains (ITMS-91064)');
}
const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
// Под иконкой — «Glowtrail» (название в App Store «Glowtrail: Light the Path» задаётся в App Store Connect).
ok(/<key>CFBundleDisplayName<\/key>\s*<string>Glowtrail<\/string>/.test(plist), 'имя под иконкой: Glowtrail (CFBundleDisplayName)');
const cap = readFileSync('capacitor.config.ts', 'utf8');
ok(cap.includes("appId: 'com.severgames.glowtrail'") && cap.includes("appName: 'Glowtrail'"), 'capacitor.config: appId и appName');
ok(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist), 'ITSAppUsesNonExemptEncryption = NO');
// PNG: ширина и высота — байты 16–23, тип цвета — байт 25 (2 — RGB без альфы, 6 — RGBA).
const icon = readFileSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
const w = icon.readUInt32BE(16);
const h = icon.readUInt32BE(20);
ok(w === 1024 && h === 1024, `иконка ${w}×${h}`);
ok(icon[25] === 2 || icon[25] === 0, 'иконка без прозрачности');
ok(/href="mailto:[^"%]+@[^"]+"/.test(readFileSync('site/privacy.html', 'utf8')), 'почта поддержки в политике конфиденциальности (site/privacy.html)');

// Аналитика и ошибки (Р5): GoogleService-Info.plist лежит в ios/App/App и добавлен в ресурсы App (перетащить в Xcode),
// DSN Sentry задан для сборки приложения. Без них игра работает, но статистики и отчётов о сбоях не будет.
ok(existsSync('ios/App/App/GoogleService-Info.plist') && pbx.includes('GoogleService-Info.plist in Resources'), 'GoogleService-Info.plist в ресурсах App (Firebase)');
const appEnv = ['.env.app', '.env.app.local', '.env.local', '.env.production'].map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')).join('\n');
// Sentry: DSN, окружение (в сборке для App Store — production), токен не в git, фаза загрузки dSYM.
const sentryEnv: Record<string, string> = {};
for (const f of ['.env.app', '.env.app.local', '.env.local']) {
  if (!existsSync(f)) continue;
  for (const m of readFileSync(f, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) if (!sentryEnv[m[1]] && m[2].trim()) sentryEnv[m[1]] = m[2].trim();
}
for (const p of sentryEnvProblems({ ...sentryEnv, ...process.env })) ok(false, `Sentry: ${p}`);
if (!sentryEnvProblems({ ...sentryEnv, ...process.env }).length) ok(true, `Sentry: DSN и окружение ${sentryEnv.VITE_SENTRY_ENV}`);
const leaks = trackedTokenFiles();
ok(leaks.length === 0, `токен Sentry не в git${leaks.length ? ` (${leaks.join(', ')})` : ''}`);
ok(pbx.includes('sentry-dsym-upload.sh') && /DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym"/.test(pbx), 'Sentry: фаза загрузки dSYM (Release, dwarf-with-dsym)');
ok(/<key>FIREBASE_ANALYTICS_COLLECTION_ENABLED<\/key>\s*<false\/>/.test(plist), 'Firebase Analytics выключен до согласия (Info.plist)');
// Реклама и покупки (Р4): текст ATT, SKAdNetwork, StoreKit-файл; боевые ID AdMob и ключ RevenueCat — перед релизом.
ok(/<key>NSUserTrackingUsageDescription<\/key>/.test(plist) && IOS_LANGS.every((l) => existsSync(`ios/App/App/${l}.lproj/InfoPlist.strings`)), 'текст запроса ATT (Info.plist и InfoPlist.strings)');
ok((plist.match(/\.skadnetwork<\/string>/g) ?? []).length >= 50, 'SKAdNetworkItems (AdMob)');
ok(existsSync('ios/App/Glowtrail.storekit'), 'StoreKit-файл Glowtrail.storekit');
const admobApp = /<key>GADApplicationIdentifier<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] ?? '';
ok(!!admobApp && !admobApp.startsWith('ca-app-pub-3940256099942544'), `боевой ID приложения AdMob (GADApplicationIdentifier ${admobApp || '—'})`);
ok(/^VITE_ADMOB_TEST=0/m.test(appEnv) && /^VITE_ADMOB_IOS_REWARDED=ca-app-pub-.+/m.test(appEnv) && /^VITE_ADMOB_IOS_INTERSTITIAL=ca-app-pub-.+/m.test(appEnv), 'боевые блоки AdMob (VITE_ADMOB_TEST=0, VITE_ADMOB_IOS_* в .env.app)');
// RevenueCat: боевой appl_…; в сборке для App Store — без ключа Test Store (test_…) в окружении и в бандле.
const assets = 'ios/App/App/public/assets';
const bundle = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => readFileSync(`${assets}/${f}`, 'utf8')).join('\n') : undefined;
// Сборка для App Store: в бандле только боевые блоки AdMob, тестовых ID Google нет вовсе (сборка 48 их ещё несла).
if (/^VITE_ADMOB_TEST=0/m.test(appEnv)) {
  const units = ['REWARDED', 'INTERSTITIAL'].map((k) => new RegExp(`^VITE_ADMOB_IOS_${k}=(.+)$`, 'm').exec(appEnv)?.[1]?.trim() ?? '');
  const adProblems = bundle === undefined ? ['ios/App/App/public не собран'] : [
    ...(bundle.includes('ca-app-pub-3940256099942544') ? ['в бандле тестовые ID Google (ca-app-pub-3940256099942544)'] : []),
    ...units.filter((u) => !u || !bundle.includes(u)).map(() => 'бандл собран без боевого блока iOS — npm run build:app && npx cap sync ios'),
  ];
  ok(adProblems.length === 0, `бандл: только боевая реклама (без тестовых ID Google)${adProblems.length ? `: ${[...new Set(adProblems)].join('; ')}` : ''}`);
}
const rc = revenueCatProblems({ ...loadEnv('app', process.cwd(), 'VITE_'), ...process.env }, bundle);
ok(rc.length === 0, `ключ RevenueCat iOS (appl_…, без test_… в сборке для App Store)${rc.length ? `: ${rc.join('; ')}` : ''}`);

// Запуск: без сценового цикла UIScene сборка Xcode 27 на iOS 27 закрывается сразу (отказ App Review, сборка 41).
const scene = sceneLifecycleProblems(plist, ['ios/App/App/AppDelegate.swift', 'ios/App/App/SceneDelegate.swift'].map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')).join('\n'));
ok(scene.length === 0, `сценовый жизненный цикл UIScene${scene.length ? `: ${scene.join('; ')}` : ''}`);
if (!process.argv.includes('--no-launch')) errors.push(...(await iosLaunchCheck()));

if (errors.length) {
  console.error(`\n✗ Не готово:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\nПроект готов к архиву для TestFlight ✓');
