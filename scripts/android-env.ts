// Окружение для сборки Android из npm-скриптов: JDK (17+) и Android SDK. Берём из JAVA_HOME / ANDROID_HOME, иначе —
// из обычных мест (Android Studio, Homebrew: openjdk@21, android-commandlinetools). android/local.properties
// (в git не идёт) — путь к SDK для Gradle.

import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const first = (list: string[]) => list.find((p) => p && existsSync(p)) ?? '';

export function javaHome(): string {
  return first([
    process.env.JAVA_HOME ?? '',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
    '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home',
    '/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
  ]);
}

export function sdkRoot(): string {
  return first([
    process.env.ANDROID_HOME ?? '',
    process.env.ANDROID_SDK_ROOT ?? '',
    join(homedir(), 'Library/Android/sdk'),
    '/opt/homebrew/share/android-commandlinetools',
    join(homedir(), 'Android/Sdk'),
  ]);
}

/** Самая новая версия build-tools (zipalign, apksigner). */
export function buildTools(sdk = sdkRoot()): string {
  const dir = join(sdk, 'build-tools');
  if (!existsSync(dir)) return '';
  const v = readdirSync(dir).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  return v ? join(dir, v) : '';
}

/** Окружение для gradlew/adb; пишет android/local.properties. Пусто — чего не хватает. */
export function androidEnv(): { env: NodeJS.ProcessEnv; missing: string[] } {
  const java = javaHome();
  const sdk = sdkRoot();
  const missing: string[] = [];
  if (!java) missing.push('JDK 17+ (JAVA_HOME; brew install openjdk@21 или Android Studio)');
  if (!sdk) missing.push('Android SDK (ANDROID_HOME; Android Studio или brew install --cask android-commandlinetools)');
  if (sdk && existsSync('android')) writeFileSync('android/local.properties', `sdk.dir=${sdk}\n`);
  const path = [java && join(java, 'bin'), sdk && join(sdk, 'platform-tools'), process.env.PATH].filter(Boolean).join(':');
  return { env: { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, PATH: path }, missing };
}
