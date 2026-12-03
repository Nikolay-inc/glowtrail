import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backAction, openWindows, popBack, pushBack } from '../src/backNav';
import { isLowEndDevice, isWeakGpu } from '../src/ui/device';
import { renderScale } from '../src/ui/viewport';
import {
  admobAndroidProblems,
  elfLoadAlign,
  googleServicesProblems,
  gradleExt,
  manifestProblems,
  mergedManifestProblems,
  MIN_SDK,
  misaligned16k,
  revenueCatAndroidProblems,
} from '../scripts/android-checks';

describe('«Назад» на Android', () => {
  it('окно → экран → карта → «Выйти?»', () => {
    expect(backAction(['Menu'], 1, false)).toEqual({ kind: 'window' });
    expect(backAction(['Menu'], 0, true)).toEqual({ kind: 'auth' });
    expect(backAction(['Game', 'Rules'], 0, false)).toEqual({ kind: 'rules' });
    expect(backAction(['Game'], 0, false)).toEqual({ kind: 'level' });
    expect(backAction(['Village'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Shop'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Profile'], 0, false)).toEqual({ kind: 'go', scene: 'Menu' });
    expect(backAction(['Workshop'], 0, false)).toEqual({ kind: 'go', scene: 'Village' });
    expect(backAction(['Menu'], 0, false)).toEqual({ kind: 'exit' });
    expect(backAction(['Intro'], 0, false)).toEqual({ kind: 'ignore' });
    expect(backAction(['Consent'], 0, false)).toEqual({ kind: 'ignore' });
  });

  it('окна закрываются сверху вниз, снятое окно не закрывается', () => {
    const closed: string[] = [];
    const offA = pushBack(() => closed.push('a'));
    const offB = pushBack(() => closed.push('b'));
    pushBack(() => closed.push('c'))();
    expect(openWindows()).toBe(2);
    expect(popBack()).toBe(true);
    expect(closed).toEqual(['b']);
    offB();
    offA();
    expect(openWindows()).toBe(0);
    expect(popBack()).toBe(false);
  });
});

/** Минимальный ELF64 (little-endian) с сегментами LOAD заданного выравнивания. */
function elf64(aligns: number[]): Uint8Array {
  const phoff = 64;
  const buf = new Uint8Array(phoff + aligns.length * 56);
  const v = new DataView(buf.buffer);
  buf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]);
  v.setBigUint64(0x20, BigInt(phoff), true);
  v.setUint16(0x36, 56, true);
  v.setUint16(0x38, aligns.length, true);
  aligns.forEach((a, i) => {
    v.setUint32(phoff + i * 56, 1, true);
    v.setBigUint64(phoff + i * 56 + 0x30, BigInt(a), true);
  });
  return buf;
}

describe('android:check', () => {
  it('16 КБ: выравнивание сегментов LOAD 64-битных библиотек', () => {
    expect(elfLoadAlign(elf64([16384, 16384]))).toBe(16384);
    expect(elfLoadAlign(elf64([16384, 4096]))).toBe(4096);
    const elf32 = elf64([4096]);
    elf32[4] = 1;
    expect(elfLoadAlign(elf32)).toBeNull();
    expect(elfLoadAlign(new Uint8Array(100))).toBeNull();
    expect(misaligned16k({ 'base/lib/arm64-v8a/a.so': 16384, 'base/lib/arm64-v8a/b.so': 4096, 'base/lib/armeabi-v7a/c.so': null })).toEqual(['base/lib/arm64-v8a/b.so (4096 Б)']);
  });

  it('манифест проекта: игра, портрет, predictive back, разрешения, без точных будильников', () => {
    const xml = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(manifestProblems(xml)).toEqual([]);
    expect(manifestProblems('<manifest/>').length).toBeGreaterThan(4);
    expect(mergedManifestProblems('<uses-sdk android:targetSdkVersion="36"/><application android:appCategory="game"/>')).toEqual([]);
    expect(mergedManifestProblems('<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM"/>').length).toBe(3);
    expect(mergedManifestProblems('<uses-sdk android:minSdkVersion="23" android:targetSdkVersion="36"/><application android:appCategory="game"/>')).toHaveLength(1);
    expect(mergedManifestProblems('<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/><application android:appCategory="game"/>')).toEqual([]);
  });

  it('SDK 36, версия и номер сборки — общие с iOS', () => {
    const vars = readFileSync('android/variables.gradle', 'utf8');
    expect(gradleExt(vars, 'targetSdkVersion')).toBe('36');
    expect(gradleExt(vars, 'compileSdkVersion')).toBe('36');
    // Google Play: «для автоматической защиты требуется SDK 24 или более поздней версии» (AAB 44 с minSdk 23 отклонён).
    expect(Number(gradleExt(vars, 'minSdkVersion'))).toBeGreaterThanOrEqual(MIN_SDK);
    const gradle = readFileSync('android/app/build.gradle', 'utf8');
    expect(gradle).toContain("'app-build.json'");
    expect(gradle).toContain('versionCode appBuild');
    expect(gradle).toContain('versionName appVersion');
  });

  it('AdMob: боевые ID и выключенный тестовый режим', () => {
    expect(admobAndroidProblems({}).length).toBe(4);
    expect(admobAndroidProblems({ ADMOB_ANDROID_APP_ID: 'ca-app-pub-3940256099942544~3347511713', VITE_ADMOB_TEST: '0' }).length).toBe(3);
    expect(
      admobAndroidProblems({
        ADMOB_ANDROID_APP_ID: 'ca-app-pub-1234567890~123',
        VITE_ADMOB_ANDROID_REWARDED: 'ca-app-pub-1234567890/1',
        VITE_ADMOB_ANDROID_INTERSTITIAL: 'ca-app-pub-1234567890/2',
        VITE_ADMOB_TEST: '0',
      }),
    ).toEqual([]);
  });

  it('RevenueCat: goog_… и без test_… в бандле', () => {
    expect(revenueCatAndroidProblems({}).length).toBe(1);
    expect(revenueCatAndroidProblems({ VITE_REVENUECAT_ANDROID_KEY: 'goog_abc' }, 'x="goog_abc"')).toEqual([]);
    expect(revenueCatAndroidProblems({ VITE_REVENUECAT_ANDROID_KEY: 'goog_abc' }, 'x="goog_abc";y="test_abcdefghijklmnopq"').length).toBe(1);
    expect(revenueCatAndroidProblems({ VITE_REVENUECAT_ANDROID_KEY: 'goog_abc' }, 'nothing').length).toBe(1);
  });

  it('google-services.json: есть клиент приложения', () => {
    expect(googleServicesProblems(null).length).toBe(1);
    expect(googleServicesProblems('{')).toEqual(['google-services.json — не JSON']);
    expect(googleServicesProblems(JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: 'com.severgames.glowtrail' } } }] }))).toEqual([]);
    expect(googleServicesProblems(JSON.stringify({ client: [] })).length).toBe(1);
  });
});

describe('слабые устройства', () => {
  it('бюджетные GPU — меньше частиц', () => {
    for (const r of ['Mali-G52 MC2', 'ARM Mali-G57 MC2', 'Mali-T830', 'PowerVR Rogue GE8320', 'Adreno (TM) 610', 'Adreno (TM) 506', 'Google SwiftShader'])
      expect(isWeakGpu(r), r).toBe(true);
    for (const r of ['Adreno (TM) 730', 'Mali-G710 MC10', 'Mali-G78', 'Apple GPU', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro)', ''])
      expect(isWeakGpu(r), r).toBe(false);
    expect(isLowEndDevice({ hardwareConcurrency: 8, deviceMemory: 4 }, 'Mali-G52 MC2')).toBe(true);
    expect(isLowEndDevice({ hardwareConcurrency: 8, deviceMemory: 8 }, 'Adreno (TM) 740')).toBe(false);
    expect(isLowEndDevice({ hardwareConcurrency: 4 }, '')).toBe(true);
  });
});

describe('холст не больше экрана', () => {
  it('DPR не выше 2, на больших экранах — как раньше', () => {
    expect(renderScale(412, 915, 1.75)).toBeCloseTo(721 / 1080, 2); // moto g06
    expect(renderScale(390, 844, 3)).toBeCloseTo(780 / 1080, 2); // iPhone: DPR 3 → 2
    expect(renderScale(800, 1280, 2)).toBe(1); // планшет
    expect(renderScale(1512, 982, 2)).toBe(1); // ноутбук
    expect(renderScale(0, 0, 2)).toBe(1);
  });
});

describe('патч Phaser для слабых GPU', () => {
  it('дуги по длине на экране и ADD без смены режима — в том файле, который берёт Vite (browser → dist/phaser.js)', () => {
    const pkg = JSON.parse(readFileSync('node_modules/phaser/package.json', 'utf8')) as { browser: string };
    const dist = readFileSync(`node_modules/phaser/${pkg.browser}`, 'utf8');
    expect(dist).toContain('arcStep = Math.min(0.25');
    expect(dist).toContain("'    if (additive > 0.5)'");
    const patch = readFileSync('patches/phaser+3.90.0.patch', 'utf8');
    for (const f of ['dist/phaser.js', 'dist/phaser.esm.js', 'GraphicsWebGLRenderer.js', 'Multi-frag.js']) expect(patch).toContain(f);
  });
});
