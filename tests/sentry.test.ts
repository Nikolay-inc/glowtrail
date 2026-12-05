import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { beforeSendScrub, IGNORE_ERRORS, scrubText, sentryDsnOf, sentryEnvironment, sentryRelease } from '../src/monitoring/sentryConfig';
import { sentryEnvProblems, tokenLeaks } from '../scripts/sentry-checks';

const init = vi.fn();
vi.mock('@sentry/capacitor', () => ({ init: (...a: unknown[]) => init(...a), setUser: vi.fn(), setTag: vi.fn(), addBreadcrumb: vi.fn(), nativeCrash: vi.fn() }));
vi.mock('@sentry/browser', () => ({ init: vi.fn() }));

const DSN = 'https://abc123@o1.ingest.de.sentry.io/456';
const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

describe('Sentry: без личных данных', () => {
  it('beforeSend вырезает почту, Bearer и JWT из сообщения, исключения и хлебных крошек', () => {
    const e = beforeSendScrub({
      message: 'login failed for player@example.com',
      exception: { values: [{ value: `Authorization: Bearer ${JWT}` }] },
      breadcrumbs: [{ message: `fetch https://x.supabase.co/auth?access_token=${JWT}&x=1`, data: { to: 'a.b@mail.ru' } }],
      request: { cookies: 'sid=1', headers: { Authorization: 'Bearer abc', Accept: 'json' } },
      user: { id: '6f1c2a3e-uuid', email: 'player@example.com', username: 'Lumo', ip_address: '1.2.3.4' },
    });
    const s = JSON.stringify(e);
    expect(s).not.toContain('@example.com');
    expect(s).not.toContain('a.b@mail.ru');
    expect(s).not.toContain(JWT);
    expect(s).not.toContain('eyJ');
    expect(s).not.toContain('sid=1');
    expect(e.user).toEqual({ id: '6f1c2a3e-uuid' });
    expect(e.request.headers).toEqual({ Accept: 'json' });
    expect(e.message).toBe('login failed for [email]');
  });

  it('пользователь без id убирается целиком', () => {
    expect(beforeSendScrub({ user: { email: 'a@b.cd' } }).user).toBeUndefined();
  });

  it('scrubText: токены в адресе и Bearer', () => {
    expect(scrubText('GET /cb?code=abc123&state=1')).toBe('GET /cb?code=[token]&state=1');
    expect(scrubText('Bearer sk.live-123')).toBe('Bearer [token]');
  });

  it('игнорируются шум и «нет рекламы», отмена покупки', () => {
    const hit = (m: string) => IGNORE_ERRORS.some((p) => (typeof p === 'string' ? m.includes(p) : p.test(m)));
    for (const m of ['ResizeObserver loop completed with undelivered notifications.', 'TypeError: Failed to fetch', 'No fill.', 'Ad not ready', 'PURCHASE_CANCELLED']) expect(hit(m)).toBe(true);
    expect(hit('TypeError: Cannot read properties of null')).toBe(false);
  });
});

describe('Sentry: настройки', () => {
  it('релиз — glowtrail@версия; DSN проверяется', () => {
    expect(sentryRelease('0.2.0')).toBe('glowtrail@0.2.0');
    expect(sentryDsnOf({})).toBe('');
    expect(sentryDsnOf({ VITE_SENTRY_DSN: 'nope' })).toBe('');
    expect(sentryDsnOf({ VITE_SENTRY_DSN: DSN })).toBe(DSN);
  });

  it('окружение: dev, веб, отладка, beta по платформе, production', () => {
    const f = { dev: false, native: true, platform: 'ios' as const, debug: false, value: 'beta' };
    expect(sentryEnvironment({ ...f, dev: true })).toBe('development');
    expect(sentryEnvironment({ ...f, native: false, platform: 'web' })).toBe('web');
    expect(sentryEnvironment({ ...f, debug: true, value: 'production' })).toBe('development');
    expect(sentryEnvironment(f)).toBe('testflight');
    expect(sentryEnvironment({ ...f, platform: 'android' })).toBe('closed-test');
    expect(sentryEnvironment({ ...f, value: '' })).toBe('testflight');
    expect(sentryEnvironment({ ...f, platform: 'android', value: 'production' })).toBe('production');
  });

  it('нативный ранний старт берёт те же release, dist и environment', () => {
    const cap = readFileSync('capacitor.config.ts', 'utf8');
    expect(cap).toContain('release: version ? `glowtrail@${version}` : \'\'');
    expect(cap).toMatch(/environment: appEnv\('VITE_SENTRY_ENV'\)/);
    expect(readFileSync('ios/App/App/AppDelegate.swift', 'utf8')).toMatch(/options\.environment = environment\(cfg\["environment"\]/);
    expect(readFileSync('android/app/src/main/java/com/severgames/glowtrail/NativeSentry.java', 'utf8')).toMatch(/BuildConfig\.DEBUG\) return "development"/);
    expect(readFileSync('vite.config.ts', 'utf8')).toContain('release: { name: `glowtrail@${pkg.version}`, dist: String(appBuild) }');
  });
});

describe('Sentry: запуск', () => {
  beforeEach(() => {
    init.mockClear();
    vi.resetModules();
  });

  it('пустой DSN — Sentry не стартует', async () => {
    const { initSentry, sentryOn } = await import('../src/monitoring/sentry');
    expect(initSentry({})).toBe(false);
    expect(initSentry({ VITE_SENTRY_DSN: 'not a dsn' })).toBe(false);
    expect(init).not.toHaveBeenCalled();
    expect(sentryOn()).toBe(false);
  });

  it('с DSN — только ошибки: без трассировки и логов, без PII, с нативными падениями', async () => {
    vi.stubEnv('DEV', false);
    const { initSentry } = await import('../src/monitoring/sentry');
    expect(initSentry({ VITE_SENTRY_DSN: DSN })).toBe(true);
    const opts = init.mock.calls[0][0];
    expect(opts).toMatchObject({ dsn: DSN, tracesSampleRate: 0, enableLogs: false, sendDefaultPii: false, enableNative: true, enableNativeCrashHandling: true, environment: 'web' });
    expect(opts.release).toMatch(/^glowtrail@\d+\.\d+\.\d+$/);
    expect(opts.integrations).toBeUndefined();
    vi.unstubAllEnvs();
  });
});

describe('Sentry: проверки перед релизом', () => {
  it('DSN, окружение и production в сборке для магазина', () => {
    expect(sentryEnvProblems({})).toHaveLength(2);
    expect(sentryEnvProblems({ VITE_SENTRY_DSN: DSN, VITE_SENTRY_ENV: 'beta' })).toEqual([]);
    expect(sentryEnvProblems({ VITE_SENTRY_DSN: DSN, VITE_SENTRY_ENV: 'beta', VITE_ADMOB_TEST: '0' })).toHaveLength(1);
    expect(sentryEnvProblems({ VITE_SENTRY_DSN: DSN, VITE_SENTRY_ENV: 'production', VITE_ADMOB_TEST: '0' })).toEqual([]);
    expect(sentryEnvProblems({ VITE_SENTRY_DSN: DSN, VITE_SENTRY_ENV: 'staging' })).toHaveLength(1);
  });

  it('токен в файле находится, пустой — нет', () => {
    expect(tokenLeaks(['.env.example:29:SENTRY_AUTH_TOKEN=', 'README.md:5:SENTRY_AUTH_TOKEN=<токен>'])).toEqual([]);
    expect(tokenLeaks(['.env.app:3:SENTRY_AUTH_TOKEN=sntrys_' + 'abcdefghijklmnopqrstuvwxyz0123'])).toHaveLength(1);
    expect(tokenLeaks(['x.ts:1:const t = "sntryu_' + 'abcdefghijklmnopqrstuvwxyz"'])).toHaveLength(1);
  });

  it('.env.local с токеном не попадает в git', () => {
    expect(readFileSync('.gitignore', 'utf8')).toMatch(/^\.env\.local$/m);
  });
});
