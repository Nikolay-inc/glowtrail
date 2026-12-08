/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { sentryVitePlugin } from '@sentry/vite-plugin';

// Версия и номер сборки (scripts/app-version.ts) — показываем в профиле и прикладываем к отзыву.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const appBuild = existsSync('app-build.json') ? (JSON.parse(readFileSync('app-build.json', 'utf8')) as { build: number }).build : 0;

/**
 * Страница политики конфиденциальности: site/privacy.html → privacy.html в сборке (и в dev-сервере).
 * Почта поддержки записана в самой странице (та же, что SUPPORT_EMAIL в src/feedback.ts — сверяет тест).
 */
function privacyPage(): Plugin {
  const render = () => readFileSync('site/privacy.html', 'utf8');
  return {
    name: 'privacy-page',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'privacy.html', source: render() });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.endsWith('/privacy.html')) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(render());
      });
    },
  };
}

/**
 * Source maps для Sentry: при сборке (web и приложение) с SENTRY_AUTH_TOKEN, SENTRY_ORG и SENTRY_PROJECT (токен — только
 * в .env.local или окружении сборки) карты собираются скрытыми, загружаются в Sentry под релизом glowtrail@<версия>
 * и dist = номер сборки (как в src/monitoring/sentry.ts) и удаляются из dist — на сайт и в приложение не попадают.
 * Без токена — обычная сборка без карт и предупреждение.
 */
function sentrySourceMaps(command: string, mode: string): Plugin[] {
  const env = loadEnv(mode, process.cwd(), '');
  if (command !== 'build' || process.env.VITEST) return [];
  if (!env.SENTRY_AUTH_TOKEN || !env.SENTRY_ORG || !env.SENTRY_PROJECT) {
    if (env.VITE_SENTRY_DSN) console.warn('⚠ Sentry: source maps не загружаются — нет SENTRY_AUTH_TOKEN/SENTRY_ORG/SENTRY_PROJECT (стек ошибок будет минифицирован)');
    return [];
  }
  // CLI Sentry внутри плагина поднимает свой SDK (телеметрия CLI) с рабочим потоком — он держит Node после сборки,
  // и `vite build` не завершается. Телеметрию CLI выключаем, а после сборки даём процессу выйти (таймер unref:
  // если всё завершилось само, он не мешает).
  process.env.SENTRY_CLI_NO_TELEMETRY = '1';
  const exitAfterBuild: Plugin = {
    name: 'sentry-exit-after-build',
    apply: 'build',
    closeBundle: { order: 'post', handler: () => void setTimeout(() => process.exit(process.exitCode ?? 0), 2000).unref() },
  };
  return [...sentryVitePlugin({
    org: env.SENTRY_ORG,
    project: env.SENTRY_PROJECT,
    authToken: env.SENTRY_AUTH_TOKEN,
    url: env.SENTRY_URL || undefined,
    release: { name: `glowtrail@${pkg.version}`, dist: String(appBuild) },
    sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
    telemetry: false,
    debug: env.SENTRY_DEBUG === '1',
  }), exitAfterBuild];
}

export default defineConfig(({ command, mode }) => {
  const maps = sentrySourceMaps(command, mode);
  return config(command, mode, maps);
});

const config = (command: string, mode: string, maps: Plugin[]) => ({
  plugins: [privacyPage(), ...maps],
  // GitHub Pages: игра живёт по адресу /glowtrail/. Приложение (Capacitor, mode app): относительные пути.
  // Локально — в корне.
  base: command !== 'build' ? '/' : mode === 'app' ? './' : '/glowtrail/',
  build: {
    chunkSizeWarningLimit: 2000,
    // Скрытые карты — только для загрузки в Sentry (см. sentrySourceMaps), иначе без карт.
    sourcemap: maps.length ? ('hidden' as const) : false,
  },
  // npm run i18n-check: без перезагрузки страницы при правке файлов во время проверки.
  // Сканер зависимостей — только от входа игры: по умолчанию он обходит все .html проекта (tools/, сборки android/),
  // падает на чужом коде, и зависимости находятся уже на ходу — Vite перезагружает страницу посреди i18n-check
  // (в CI на время перезагрузки — две копии Phaser, сцены без ключей, «no scene Menu»).
  optimizeDeps: { entries: ['index.html'] },
  server: process.env.GLOW_NO_HMR ? { hmr: false, watch: { ignored: ['**/*'] } } : undefined,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(appBuild),
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Тесты с решателем проходят все 30 уровней — на CI это дольше стандартных 5 с.
    testTimeout: 60_000,
  },
});
