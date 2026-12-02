// Кнопка и жест «Назад» на Android (@capacitor/app backButton, predictive back — enableOnBackInvokedCallback):
// 1) открыто окно — закрыть его (форма аккаунта, карточки правил, окно Modal — сверху вниз);
// 2) экран — вернуться на карту (с уровня — как «На карту», из мастерской — в деревню);
// 3) на карте — спросить «Выйти из игры?».
// Окна регистрируются сами (Modal — в конструкторе), решение по сценам — чистая функция backAction (тест).

/** Окна, которые закрывает «Назад»: последнее открытое — первым. */
const stack: (() => void)[] = [];

/** Зарегистрировать окно: close вызывается по «Назад». Возвращает функцию снятия (при закрытии окна). */
export function pushBack(close: () => void): () => void {
  stack.push(close);
  return () => {
    const i = stack.lastIndexOf(close);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Закрыть верхнее окно; false — окон нет. */
export function popBack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
}

export const openWindows = () => stack.length;

export type BackAction =
  | { kind: 'auth' } // HTML-форма аккаунта
  | { kind: 'window' } // окно Modal
  | { kind: 'rules' } // карточки правил поверх экрана
  | { kind: 'ignore' } // вступление, сцены входа в мир, согласие — ждём их окончания
  | { kind: 'level' } // уровень → на карту (GameScene, APP_BACK)
  | { kind: 'exit' } // карта → «Выйти из игры?»
  | { kind: 'go'; scene: string };

/** Сцены, где «Назад» ничего не делает: короткие заставки и согласие (решение нужно принять). */
const IGNORE = ['Intro', 'ForestIntro', 'PeaksIntro', 'Consent', 'Boot'];

/** Что делать по «Назад»: active — ключи активных сцен, windows — открытых окон, auth — открыта форма аккаунта. */
export function backAction(active: string[], windows: number, auth: boolean): BackAction {
  if (auth) return { kind: 'auth' };
  if (active.includes('Rules')) return { kind: 'rules' };
  if (windows > 0) return { kind: 'window' };
  if (active.some((k) => IGNORE.includes(k))) return { kind: 'ignore' };
  if (active.includes('Game')) return { kind: 'level' };
  if (active.includes('Menu')) return { kind: 'exit' };
  if (active.includes('Workshop')) return { kind: 'go', scene: 'Village' };
  return { kind: 'go', scene: 'Menu' }; // деревня, магазин, профиль, статистика
}
