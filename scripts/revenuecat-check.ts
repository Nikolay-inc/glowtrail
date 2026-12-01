// Ключ RevenueCat в сборке приложения (для npm run ios:check; чистая функция — тест в tests/monetization.test.ts).
// iOS — только боевой публичный ключ appl_…; ключ Test Store (test_…) допустим лишь в тестовом режиме при явном
// VITE_RC_TEST_STORE=1, а в сборке для App Store (VITE_ADMOB_TEST=0) его не должно быть ни в окружении, ни в бандле.

export type AppEnv = Record<string, string | undefined>;

const TEST_KEY_IN_JS = /["'`]test_[A-Za-z0-9]{16,}["'`]/;

/** Проблемы с ключом RevenueCat; env — окружение сборки (`--mode app`), bundle — JS из ios/App/App/public (если собран). */
export function revenueCatProblems(env: AppEnv, bundle?: string): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const key = v('VITE_REVENUECAT_IOS_KEY');
  const appStore = v('VITE_ADMOB_TEST') === '0';
  const out: string[] = [];
  if (!/^appl_[A-Za-z0-9]+$/.test(key)) out.push(`VITE_REVENUECAT_IOS_KEY — нужен боевой публичный ключ appl_… (сейчас ${key ? `${key.slice(0, 5)}…` : 'пусто'})`);
  if (appStore) {
    if (v('VITE_RC_TEST_STORE') === '1') out.push('сборка для App Store (VITE_ADMOB_TEST=0) с VITE_RC_TEST_STORE=1 — убрать');
    if (v('VITE_REVENUECAT_IOS_TEST_KEY')) out.push('сборка для App Store (VITE_ADMOB_TEST=0) с ключом Test Store VITE_REVENUECAT_IOS_TEST_KEY — убрать');
    if (bundle && TEST_KEY_IN_JS.test(bundle)) out.push('в ios/App/App/public попал ключ Test Store RevenueCat (test_…) — пересобрать без него');
  }
  if (bundle !== undefined && key.startsWith('appl_') && !bundle.includes(key)) out.push('ios/App/App/public собрана без ключа RevenueCat — npx vite build --mode app && npx cap sync ios');
  return out;
}
