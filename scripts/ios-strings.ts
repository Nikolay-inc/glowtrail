// npm run ios:strings — нативные тексты на всех языках игры из i18n (src/monetization/iosStrings.ts):
//  • iOS: ios/App/App/<язык>.lproj/InfoPlist.strings — название под иконкой «Glowtrail» и текст запроса ATT
//    (NSUserTrackingUsageDescription, ключ i18n — ATT_TEXT_KEY); файлы и языки (knownRegions) — в project.pbxproj;
//  • Android: android/app/src/main/res/values-<язык>/strings.xml (app_name «Glowtrail») и res/xml/locales_config.xml.
// Запускать после изменения перевода или списка языков; тесты (tests/monetization.test.ts, tests/i18n.test.ts) сверяют файлы.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { androidLocalesConfig, androidStrings, androidValuesDir, infoPlistStrings, IOS_LANGS, patchPbxproj } from '../src/monetization/iosStrings';

for (const lang of IOS_LANGS) {
  const dir = `ios/App/App/${lang}.lproj`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/InfoPlist.strings`, infoPlistStrings(lang));
}
const PBX = 'ios/App/App.xcodeproj/project.pbxproj';
writeFileSync(PBX, patchPbxproj(readFileSync(PBX, 'utf8')));
console.log(`iOS: ${IOS_LANGS.length} × InfoPlist.strings, ${PBX}`);

const RES = 'android/app/src/main/res';
for (const lang of IOS_LANGS) {
  const dir = `${RES}/${androidValuesDir(lang)}`;
  mkdirSync(dir, { recursive: true });
  if (lang === 'en') continue; // values/strings.xml — основной, в нём ещё package_name и схема ссылок
  writeFileSync(`${dir}/strings.xml`, androidStrings());
}
mkdirSync(`${RES}/xml`, { recursive: true });
writeFileSync(`${RES}/xml/locales_config.xml`, androidLocalesConfig());
console.log(`Android: ${IOS_LANGS.length - 1} × values-*/strings.xml, ${RES}/xml/locales_config.xml`);
