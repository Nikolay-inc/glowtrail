// npm run android:bundle — подписанный AAB для Google Play: веб-часть (vite --mode app) → cap sync android →
// gradlew bundleRelease. Номер сборки НЕ поднимается: versionCode = номер из app-build.json (тот же, что у iOS,
// его поднимает npm run build:app / version:bump), versionName — версия из package.json.
// Подпись — upload key из android/keystore.properties (в git не идёт). Готовый AAB копируется в artifacts/android/.
// Флаг --apk — ещё и release APK (для установки на телефон и проверки zipalign -P 16).

import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { androidEnv, sdkRoot } from './android-env';
import { gradleExt } from './android-checks';

const { env, missing } = androidEnv();
if (missing.length) {
  console.error(`Не найдено: ${missing.join('; ')}`);
  process.exit(1);
}
if (!existsSync('android/keystore.properties')) {
  console.error('Нет android/keystore.properties (upload key) — без него AAB не подписать. См. README «Google Play».');
  process.exit(1);
}
// Без файла ключа Gradle молча соберёт НЕподписанный AAB — останавливаемся сразу.
const storeFile = /^storeFile=(.+)$/m.exec(readFileSync('android/keystore.properties', 'utf8'))?.[1]?.trim() ?? '';
if (!storeFile || !existsSync(`android/${storeFile}`)) {
  console.error(`Нет файла upload key android/${storeFile || '<storeFile>'} (путь из keystore.properties) — верните его на место.`);
  process.exit(1);
}
// Без NDK AGP молча не кладёт символы нативных библиотек в AAB (Play предупреждает, сбои нечитаемы).
const ndk = gradleExt(readFileSync('android/variables.gradle', 'utf8'), 'ndkVersion');
if (!ndk || !existsSync(join(sdkRoot(), 'ndk', ndk))) {
  console.error(`Нет Android NDK ${ndk} — установите: sdkmanager "ndk;${ndk}"`);
  process.exit(1);
}
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
const build = (JSON.parse(readFileSync('app-build.json', 'utf8')) as { build: number }).build;
const run = (cmd: string, cwd = '.') => execSync(cmd, { stdio: 'inherit', cwd, env });

console.log(`Glowtrail ${version} (${build}) для Google Play`);
run('npx tsc --noEmit');
run('npx vite build --mode app');
run('npx cap sync android');
const apk = process.argv.includes('--apk');
run(`./gradlew --no-daemon ${apk ? 'bundleRelease assembleRelease' : 'bundleRelease'}`, 'android');

mkdirSync('artifacts/android', { recursive: true });
const aab = `artifacts/android/glowtrail-${version}-${build}.aab`;
copyFileSync('android/app/build/outputs/bundle/release/app-release.aab', aab);
console.log(`\n✓ AAB: ${aab} (versionCode ${build}, versionName ${version})`);
if (apk) {
  const out = `artifacts/android/glowtrail-${version}-${build}.apk`;
  copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out);
  console.log(`✓ APK: ${out}`);
}
console.log('Проверка перед загрузкой в Play: npm run android:check');
