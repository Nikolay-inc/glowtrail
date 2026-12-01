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
    // Android 15 рисует приложение под системными панелями — Capacitor сдвигает веб-вью внутрь.
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    // Не плагин — настройки для нативного кода приложения: AppDelegate (iOS) запускает Sentry до веб-вью,
    // чтобы ловить падения на запуске. Без DSN — не запускается.
    GlowtrailNative: {
      sentryDsn,
      release: version && build ? `glowtrail@${version}+${build}` : '',
      dist: build,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false, // прячем сами, когда игра готова
      backgroundColor: '#0b0f27',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK', // светлый текст на тёмном фоне
      backgroundColor: '#0b0f27',
      // iOS: фон игры виден и под статус-баром; на Android веб-вью под статус-баром не заходит (main.ts).
      overlaysWebView: true,
    },
  },
};

export default config;
