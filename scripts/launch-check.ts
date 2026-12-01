// Проверка, что Release-сборка запускается на чистом симуляторе iPad и iPhone (последняя iOS из установленных).
// Зачем: App Review отклонил сборку 41 («закрывается сразу после запуска») — Xcode 27 требует сценовый жизненный
// цикл UIScene, без него iOS 27 не запускает приложение, а на iPhone с iOS 26 всё работало.
//
// Что делает: собирает Release под симулятор из текущего ios/ (то есть с тем, что положил `cap sync`), для каждого
// устройства создаёт временный симулятор, загружает его, ставит приложение, запускает и через 20 с проверяет,
// что процесс жив и в журнале нет «failed to launch» / падения. Скриншоты — artifacts/ios-launch/. Симуляторы
// по одному (два свежих сразу перегружают машину) и удаляются в конце.
//
//   npm run ios:launch-check                    — отдельно
//   npm run ios:check                           — вместе с проверкой проекта (пропустить: --no-launch)

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BUNDLE_ID = 'com.severgames.glowtrail';
const ALIVE_SECONDS = 20;

const run = (cmd: string, args: string[], opts: { quiet?: boolean } = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: opts.quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
const simctl = (...args: string[]) => run('xcrun', ['simctl', ...args], { quiet: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Runtime {
  identifier: string;
  version: string;
  platform: string;
  isAvailable: boolean;
}
interface DeviceType {
  identifier: string;
  name: string;
  productFamily: string;
}

/** Последний установленный рантайм iOS и типы устройств iPad Air / iPhone для него. */
function pickTargets(): { runtime: Runtime; devices: DeviceType[] } {
  const rts = (JSON.parse(simctl('list', 'runtimes', '-j')) as { runtimes: (Runtime & { supportedDeviceTypes: DeviceType[] })[] }).runtimes
    .filter((r) => r.platform === 'iOS' && r.isAvailable)
    .sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }));
  const runtime = rts.at(-1);
  if (!runtime) throw new Error('нет ни одного рантайма iOS-симулятора (xcodebuild -downloadPlatform iOS)');
  const types = runtime.supportedDeviceTypes;
  // Самые новые модели: iPad Air с наибольшим чипом M (App Review часто проверяет iPhone-приложения на iPad)
  // и «iPhone N Pro» с наибольшим N.
  const best = (list: DeviceType[], score: (t: DeviceType) => number) => list.map((t) => [score(t), t] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0]?.[1];
  const ipad =
    best(types, (t) => (/^iPad Air/.test(t.name) ? Number(/\(M(\d+)\)/.exec(t.name)?.[1] ?? 0) * 100 + Number(/(\d+)-inch/.exec(t.name)?.[1] ?? 0) * -1 + 50 : 0)) ??
    types.find((t) => t.productFamily === 'iPad');
  const iphone = best(types, (t) => Number(/^iPhone (\d+) Pro$/.exec(t.name)?.[1] ?? 0)) ?? types.find((t) => t.productFamily === 'iPhone');
  return { runtime, devices: [ipad, iphone].filter((d): d is DeviceType => !!d) };
}

function buildRelease(derived: string): string {
  console.log('… Release-сборка под симулятор (xcodebuild)');
  try {
    run('xcodebuild', [
      '-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Release',
      '-sdk', 'iphonesimulator', '-destination', 'generic/platform=iOS Simulator',
      '-derivedDataPath', derived, 'CODE_SIGNING_ALLOWED=NO', '-quiet', 'build',
    ]);
  } catch (e) {
    throw new Error(`xcodebuild не собрал Release под симулятор: ${(e as Error).message.split('\n')[0]}`);
  }
  const app = join(derived, 'Build/Products/Release-iphonesimulator/App.app');
  if (!existsSync(app)) throw new Error(`нет ${app}`);
  return app;
}

/** Нагрузка машины (средняя за минуту): свежий симулятор первые минуты сильно грузит процессор. */
const loadAvg = () => Number(run('sysctl', ['-n', 'vm.loadavg'], { quiet: true }).trim().split(/\s+/)[1]) || 0;

async function checkDevice(app: string, runtime: Runtime, type: DeviceType, shots: string): Promise<string | null> {
  const label = `${type.name} (iOS ${runtime.version})`;
  const udid = simctl('create', `glowtrail-check ${type.name}`, type.identifier, runtime.identifier).trim();
  let logProc: ReturnType<typeof spawn> | null = null;
  try {
    simctl('boot', udid);
    simctl('bootstatus', udid, '-b');
    // Дать системе симулятора доделать первую загрузку (иначе веб-вью стартует минутами).
    for (let i = 0; i < 60 && loadAvg() > 60; i++) await sleep(3000);
    simctl('install', udid, app);
    let log = '';
    logProc = spawn('xcrun', ['simctl', 'spawn', udid, 'log', 'stream', '--style', 'compact', '--predicate', `process == "App" OR eventMessage CONTAINS "${BUNDLE_ID}"`]);
    logProc.stdout?.on('data', (d: Buffer) => (log += d.toString()));
    await sleep(1500);
    simctl('launch', udid, BUNDLE_ID);
    let alive = true;
    for (let i = 0; i < ALIVE_SECONDS; i++) {
      await sleep(1000);
      if (!simctl('spawn', udid, 'launchctl', 'list').includes(`UIKitApplication:${BUNDLE_ID}`)) {
        alive = false;
        break;
      }
    }
    try {
      simctl('io', udid, 'screenshot', join(shots, `${type.name.replace(/[^\w.-]+/g, '_')}.png`));
    } catch {
      /* скриншот не обязателен */
    }
    const failed = /failed to launch|UIScene life cycle is required|Terminating app due to uncaught exception|termination reported by launchd/i.exec(log)?.[0];
    if (!alive || failed) {
      const reason = /Application failed to launch:[^\n]*|reason: '[^']*'/.exec(log)?.[0] ?? failed ?? 'процесс завершился';
      return `${label}: приложение закрылось после запуска — ${reason}`;
    }
    console.log(`✓ запускается на чистом ${label}, жив через ${ALIVE_SECONDS} с`);
    return null;
  } finally {
    logProc?.kill();
    try {
      simctl('shutdown', udid);
    } catch {
      /* уже выключен */
    }
    simctl('delete', udid);
  }
}

/**
 * Сценовый жизненный цикл (Apple TN3187): в Info.plist — UIApplicationSceneManifest, в нём для роли
 * UIWindowSceneSessionRoleApplication конфигурация с делегатом именно `$(PRODUCT_MODULE_NAME).SceneDelegate`
 * (и storyboard Main), без UIMainStoryboardFile; в Swift — класс `SceneDelegate: …UIWindowSceneDelegate`.
 * Возвращает список проблем (пусто — всё на месте).
 */
export function sceneLifecycleProblems(plist: string, swift: string): string[] {
  const out: string[] = [];
  const manifest = /<key>UIApplicationSceneManifest<\/key>\s*<dict>([\s\S]*?)\n\t<\/dict>/.exec(plist)?.[1];
  if (!manifest) return ['в Info.plist нет UIApplicationSceneManifest'];
  const role = /<key>UIWindowSceneSessionRoleApplication<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(manifest)?.[1];
  if (!role) out.push('в манифесте нет конфигурации UIWindowSceneSessionRoleApplication');
  else {
    if (!/<key>UISceneDelegateClassName<\/key>\s*<string>\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate<\/string>/.test(role))
      out.push('делегат сцены в UIWindowSceneSessionRoleApplication — не $(PRODUCT_MODULE_NAME).SceneDelegate');
    if (!/<key>UISceneStoryboardFile<\/key>\s*<string>Main<\/string>/.test(role)) out.push('у сцены нет UISceneStoryboardFile = Main');
  }
  if (!/<key>UIApplicationSupportsMultipleScenes<\/key>\s*<false\/>/.test(manifest)) out.push('UIApplicationSupportsMultipleScenes должно быть NO');
  if (/<key>UIMainStoryboardFile<\/key>/.test(plist)) out.push('UIMainStoryboardFile лишний при сценовом цикле');
  if (!/class\s+SceneDelegate\s*:[^{]*\bUIWindowSceneDelegate\b/.test(swift)) out.push('нет класса SceneDelegate: UIWindowSceneDelegate (AppDelegate.swift или SceneDelegate.swift)');
  return out;
}

/** Возвращает список ошибок (пусто — всё запустилось). */
export async function iosLaunchCheck(): Promise<string[]> {
  const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
  const errors: string[] = [];
  const swift = ['ios/App/App/AppDelegate.swift', 'ios/App/App/SceneDelegate.swift'].map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')).join('\n');
  for (const p of sceneLifecycleProblems(plist, swift)) errors.push(`UIScene: ${p} — iOS 27 не запустит сборку Xcode 27`);
  if (!existsSync('ios/App/App/public/index.html')) return [...errors, 'нет ios/App/App/public — сначала npm run cap:sync'];
  const derived = mkdtempSync(join(tmpdir(), 'glowtrail-launch-'));
  const shots = 'artifacts/ios-launch';
  mkdirSync(shots, { recursive: true });
  try {
    const { runtime, devices } = pickTargets();
    const app = buildRelease(derived);
    for (const d of devices) {
      const err = await checkDevice(app, runtime, d, shots);
      if (err) errors.push(err);
    }
  } catch (e) {
    errors.push((e as Error).message);
  } finally {
    rmSync(derived, { recursive: true, force: true });
  }
  return errors;
}
