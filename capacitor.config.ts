import type { CapacitorConfig } from '@capacitor/cli';
import { existsSync, readFileSync } from 'node:fs';

/**
 * Значение переменной сборки приложения (как у Vite в режиме app): окружение, затем .env.app.local, .env.app,
 * .env.local, .env. Нужно для нативной части: `cap sync` пишет его в capacitor.config.json приложения.
 */
function appEnv(key: string): string {
  if (process.env[key]) return String(process.env[key]).trim();
  for (const f of ['.env.app.local', '.env.app', '.env.local', '.env']) {
    if (!existsSync(f)) continue;
    const m = new RegExp(`^${key}=(.*)$`, 'm').exec(readFileSync(f, 'utf8'));
    if (m && m[1].trim()) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

const readJson = (f: string) => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>) : {});
const version = String(readJson('package.json').version ?? '');
const build = String(readJson('app-build.json').build ?? '');
// DSN Sentry — тот же, что у JS (src/analytics/config.ts sentryDsn); неверный или пустой — нативный Sentry выключен.
const dsn = appEnv('VITE_SENTRY_DSN');
const sentryDsn = /^https:\/\/[^@]+@[^/]+\/\d+$/.test(dsn) ? dsn : '';

// Мобильное приложение Glowtrail. appId закреплён за приложением в App Store и Google Play — не менять.
const config: CapacitorConfig = {
  appId: 'com.severgames.glowtrail',
  appName: 'Glowtrail',
  // Сборка для приложения — npm run build:app (относительные пути, base './').
  webDir: 'dist',
  backgroundColor: '#0b0f27',
  ios: {
    // Веб-вью под вырезом и полоской «домой»: безопасную зону игра считает сама (env(safe-area-inset-*)).
    contentInset: 'never',
    backgroundColor: '#0b0f27',
  },
  android: {
    backgroundColor: '#0b0f27',
    // Edge-to-edge (Android 15+ требует, на 16 не отключить): отступы веб-вью под системные панели, вырез и
    // клавиатуру ставит MainActivity сама на всех версиях Android — встроенные отступы Capacitor выключены.
    adjustMarginsForEdgeToEdge: 'disable',
  },
  plugins: {
    // Не плагин — настройки для нативного кода приложения: AppDelegate (iOS) запускает Sentry до веб-вью,
    // чтобы ловить падения на запуске. Без DSN — не запускается.
    GlowtrailNative: {
      sentryDsn,
      // Те же release/dist/environment, что у JS (src/monitoring/sentry.ts) и загруженных символов.
      release: version ? `glowtrail@${version}` : '',
      dist: build,
      // VITE_SENTRY_ENV: beta → testflight (iOS) / closed-test (Android), отладочная сборка — development (в нативном коде).
      environment: appEnv('VITE_SENTRY_ENV') || 'beta',
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false, // прячем сами, когда игра готова
      backgroundColor: '#0b0f27',
      showSpinner: false,
    },
    // Напоминание о тропе (src/notify.ts): белый фонарь (scripts/make-icons.ts → res/drawable-*/ic_stat_glowtrail.png)
    // и тёплый цвет значка на Android.
    LocalNotifications: {
      smallIcon: 'ic_stat_glowtrail',
      iconColor: '#FFB648',
    },
    StatusBar: {
      style: 'DARK', // светлый текст на тёмном фоне
      backgroundColor: '#0b0f27',
      // iOS: фон игры виден и под статус-баром; на Android статус-бар не трогаем — отступы ставит MainActivity.
      overlaysWebView: true,
    },
  },
};

export default config;
