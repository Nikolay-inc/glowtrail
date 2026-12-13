// npm run tap-check — касания в прокручиваемых списках на «телефоне» (Playwright, касания пальцем, Android):
//  1) свайп по списку магазина, начатый на кнопке цены и отпущенный над карточкой (той же — список ехал за пальцем,
//     и другой — список упёрся в край), не покупает и не открывает окно: в логе нет currency_spend и
//     purchase_confirm_shown;
//  2) список прокручен до упора вверх и вниз — каждая вкладка магазина и каждая вкладка гардероба переключается;
//  3) настоящий тап по цене открывает окно подтверждения (покупки нет, пока не нажали «Купить»);
//  4) зона системного жеста «назад» у края глушит только касания по большой площади: в деревне тап по постройке,
//     попавшей в зону жеста (ширина зоны — как у повышенной чувствительности жеста, window.__glowGestureInsets),
//     окно не открывает, а вне зоны — открывает; кнопка «Назад» в мастерской от тапа в 10 px от левого края
//     (внутри зоны 24 dp) срабатывает.
//  5) шапка карты: тап у нижнего края сундука открывает окно сундука, тап по бейджу «!» карточки «Ночной поход» —
//     окно похода (сундук не налезает на карточку, в том числе на iPhone с чёлкой).
// Ширины: 360x780, 390x844, moto g06 (412x915, DPR 2,625) и iPhone с чёлкой (375x812, безопасная зона 44/34).
// Порт — TAP_PORT (по умолчанию 5197).

import { spawn } from 'node:child_process';
import { chromium, type CDPSession, type Page } from 'playwright';
import { defaultEconomy } from '../src/core/economy';
import { LEVELS } from '../src/levels/index';
import { emptySave } from '../src/save/SaveService';

const errors: string[] = [];
const port = Number(process.env.TAP_PORT) || 5197;
const SIZES: [string, number][] = process.env.TAP_ONE ? [['360x780', 2]] : [
  ['360x780', 2],
  ['390x844', 3],
  ['412x915', 2.625],
  ['375x812', 3],
];
/** Отступы безопасной зоны телефона с чёлкой (CSS px) — игра берёт их из window.__glowSafeInsets. */
const SAFE: Record<string, { top: number; bottom: number }> = { '375x812': { top: 44, bottom: 34 } };
const UA = 'Mozilla/5.0 (Linux; Android 15; moto g06) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

type Pt = { x: number; y: number };
type Probe = { tabs: Record<string, Pt>; buys: { id: string; x: number; y: number }[]; area: { top: number; bottom: number } | null; tab: string; part: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const audit = <T>(page: Page, fn: string, ...a: unknown[]) =>
  page.evaluate(([f, args]) => (window as unknown as { __audit: Record<string, (...x: unknown[]) => unknown> }).__audit[f as string](...(args as unknown[])), [fn, a] as const) as Promise<T>;

/** Свайп пальцем (CDP): касание, шаги по 16 мс, отпускание. */
async function swipe(cdp: CDPSession, from: Pt, to: Pt, steps = 14) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }] });
    await sleep(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
}

async function tap(cdp: CDPSession, p: Pt) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
  await sleep(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
}

async function main() {
  const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GLOW_NO_HMR: '1' }, detached: true });
  const stopVite = () => {
    try {
      if (vite.pid) process.kill(-vite.pid, 'SIGTERM');
    } catch {
      /* уже завершён */
    }
    vite.stdout.destroy();
    vite.stderr.destroy();
  };
  process.once('exit', stopVite);
  await new Promise<void>((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('vite не запустился')), 30000);
    vite.stdout.on('data', (d: Buffer) => d.toString().includes('Local') && (clearTimeout(to), resolve()));
  });

  const save = emptySave();
  save.profile.tutorialDone = true;
  save.profile.nameAsked = true;
  save.profile.authPrompted = true;
  save.profile.tipsSeen = ['intro:currency'];
  LEVELS.slice(0, 14).forEach((l) => {
    save.progress.stars[l.id] = 3;
    save.progress.unlocked.push(l.id);
  });
  save.economy = { ...defaultEconomy(), coinsEarned: 5000 };

  const browser = await chromium.launch();
  try {
    for (const [size, dpr] of SIZES) {
      const [vw, vh] = size.split('x').map(Number);
      const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, userAgent: UA });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${size}: ошибка на странице: ${e.message}`));
      await page.addInitScript((s) => localStorage.getItem('glowtrail.save') || localStorage.setItem('glowtrail.save', s), JSON.stringify(save));
      if (SAFE[size]) await page.addInitScript((i) => ((window as unknown as { __glowSafeInsets: object }).__glowSafeInsets = i), SAFE[size]);
      await page.goto(`http://localhost:${port}/?audit=1&lang=uk`);
      await page.waitForFunction(() => !!(window as unknown as { __audit?: unknown }).__audit, null, { timeout: 30000 });
      const cdp = await ctx.newCDPSession(page);
      const fail = (m: string) => errors.push(`${size}: ${m}`);

      // 1) Свайп, начатый на цене: отпущен над той же карточкой и над другой (список упёрся в край).
      for (const [tab, part] of [['wardrobe', 'hat'], ['road', 'hat'], ['wardrobe', 'outfit']] as const) {
        const pr = await audit<Probe>(page, 'shopProbe', tab, part, 0);
        const a = pr.area;
        const vis = pr.buys.filter((b) => a && b.y > a.top + 30 && b.y < a.bottom - 30);
        if (!a || vis.length < 2) {
          fail(`${tab}/${part}: нет прокручиваемого списка с ценами (видно ${vis.length})`);
          continue;
        }
        const before = await audit<number>(page, 'spendCount');
        // а) короткий свайп вверх с цены нижнего ряда: список едет за пальцем, отпускание — над той же ценой;
        const b = vis[vis.length - 1];
        await swipe(cdp, b, { x: b.x, y: b.y - 30 }, 8);
        // б) со списком вверху — вниз с цены верхнего ряда на цену под ней: список упёрся, палец отпущен над другой.
        await audit<Probe>(page, 'shopProbe', tab, part, 0);
        // Цена, под которой в том же столбце видна ещё одна (у наград и надетых вещей цены нет).
        const pair = vis.map((t) => [t, vis.find((x) => Math.abs(x.x - t.x) < 2 && x.y > t.y + 20)] as const).find(([, d]) => d);
        // Нет такой (низкий экран с чёлкой: видно два ряда) — цена в ряду ниже в другом столбце: тоже чужая карточка.
        const [top, below] = pair ?? [vis[0], vis.find((x) => x.y > vis[0].y + 20)];
        if (below) await swipe(cdp, top, below, 12);
        else fail(`${tab}/${part}: нет цены под ценой для свайпа`);
        const after = await audit<number>(page, 'spendCount');
        const modals = await audit<number>(page, 'shopModal');
        if (after !== before) fail(`${tab}/${part}: свайп по списку засчитан как покупка (событий: ${after - before})`);
        if (modals) fail(`${tab}/${part}: после свайпа открылось окно`);
      }

      // 2) Вкладки при списке, прокрученном до упора вниз и вверх.
      const TABS = ['wardrobe', 'lamp', 'road', 'arch', 'purchases'];
      for (const k of [1, 0]) {
        for (const from of ['road', 'wardrobe']) {
          for (const to of TABS.filter((x) => x !== from)) {
            const pr = await audit<Probe>(page, 'shopProbe', from, 'hat', k);
            const p = pr.tabs[`tab:${to}`];
            if (!p) {
              fail(`нет вкладки ${to}`);
              continue;
            }
            await tap(cdp, p);
            await sleep(400);
            const st = await audit<Probe>(page, 'shopState');
            if (st.tab !== to) fail(`вкладка «${to}» не переключилась (с «${from}», список ${k ? 'внизу' : 'вверху'}; сейчас «${st.tab}»)`);
          }
        }
        const PARTS = ['hat', 'face', 'outfit', 'staff', 'accessory', 'pet', 'trail', 'sets'];
        for (const to of PARTS.filter((x) => x !== 'outfit')) {
          const pr = await audit<Probe>(page, 'shopProbe', 'wardrobe', 'outfit', k);
          const p = pr.tabs[`part:${to}`];
          if (!p) {
            fail(`нет вкладки гардероба ${to}`);
            continue;
          }
          await tap(cdp, p);
          await sleep(400);
          const st = await audit<Probe>(page, 'shopState');
          if (st.part !== to) fail(`вкладка гардероба «${to}» не переключилась (список ${k ? 'внизу' : 'вверху'}; сейчас «${st.part}»)`);
        }
      }

      // 3) Настоящий тап по цене — окно подтверждения, без покупки.
      {
        const pr = await audit<Probe>(page, 'shopProbe', 'wardrobe', 'hat', 0);
        const a = pr.area!;
        const b = pr.buys.find((x) => x.y > a.top + 30 && x.y < a.bottom - 30);
        if (!b) fail('нет видимой цены для тапа');
        else {
          const spendBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('glowtrail.save')!).log.filter((e: { ev: string }) => e.ev === 'currency_spend').length);
          await tap(cdp, b);
          await sleep(300);
          const modals = await audit<number>(page, 'shopModal');
          const spendAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('glowtrail.save')!).log.filter((e: { ev: string }) => e.ev === 'currency_spend').length);
          if (modals !== 1) fail(`тап по цене не открыл окно подтверждения (окон: ${modals})`);
          if (spendAfter !== spendBefore) fail('тап по цене купил вещь без подтверждения');
        }
      }

      // 4а) Деревня: постройка у края в зоне жеста — касание не открывает окно; вне зоны — открывает.
      {
        const pts = await audit<Record<string, Pt | null>>(page, 'tapTargets', 'bakery', 'valley');
        const p = pts.art;
        if (!p) fail('деревня: нет рисунка пекарни для касания у края');
        else {
          await page.evaluate((w) => ((window as unknown as { __glowGestureInsets?: object }).__glowGestureInsets = { left: w, right: 0 }), Math.ceil(p.x) + 4);
          await tap(cdp, p);
          if (await audit<boolean>(page, 'modalOpen')) fail('деревня: касание постройки в зоне жеста у края открыло окно');
          await page.evaluate(() => delete (window as unknown as { __glowGestureInsets?: object }).__glowGestureInsets);
          await tap(cdp, p);
          if (!(await audit<boolean>(page, 'modalOpen'))) fail('деревня: касание постройки вне зоны жеста не открыло окно');
        }
      }
      // 4б) Кнопка «Назад» в левом верхнем углу: тап в 10 px от края (зона жеста 24 dp) — нажатие.
      {
        const b = await audit<{ left: number; top: number; right: number; bottom: number } | null>(page, 'backProbe');
        if (!b) fail('мастерская: нет кнопки «Назад»');
        else if (b.left > 10 || b.right < 10) fail(`мастерская: кнопка «Назад» не доходит до 10 px от края (${Math.round(b.left)}–${Math.round(b.right)} px)`);
        else {
          await tap(cdp, { x: 10, y: (b.top + b.bottom) / 2 });
          // Переход в деревню — со своей анимацией: ждём до 3 с, а не фиксированные 500 мс.
          let sc: string[] = [];
          for (let n = 0; n < 15 && !sc.includes('Village'); n++) {
            await sleep(200);
            sc = await audit<string[]>(page, 'activeScene');
          }
          if (!sc.includes('Village')) fail(`тап по «Назад» в 10 px от края не сработал (сцены: ${sc.join(', ')})`);
        }
      }
      // 5) Шапка карты: край сундука — окно сундука, бейдж «!» похода — окно похода.
      {
        type R = { left: number; top: number; right: number; bottom: number; badge?: Pt };
        const hud = await audit<Record<string, R>>(page, 'hudProbe');
        const chest = hud.chest;
        const hike = hud.hike;
        if (!chest) fail('карта: нет сундука в шапке');
        if (!hike) fail('карта: нет карточки «Ночной поход»');
        if (chest) {
          await tap(cdp, { x: (chest.left + chest.right) / 2, y: chest.bottom - 4 });
          await sleep(400);
          const p = await audit<string[]>(page, 'panels');
          if (!p.includes('chest') || p.includes('hike')) fail(`карта: тап у нижнего края сундука открыл не окно сундука (окна: ${p.join(', ') || '—'})`);
        }
        if (hike?.badge) {
          await audit(page, 'hudProbe');
          await tap(cdp, hike.badge);
          await sleep(400);
          const p = await audit<string[]>(page, 'panels');
          if (!p.includes('hike') || p.includes('chest')) fail(`карта: тап по бейджу «Ночного похода» открыл не окно похода (окна: ${p.join(', ') || '—'})`);
        } else if (hike) fail('карта: у карточки «Ночной поход» нет бейджа «!» (проверка касания)');
      }
      process.stdout.write(`  ${size}: проверено\n`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    stopVite();
  }
  if (errors.length) {
    console.error(`\ntap-check: ${errors.length} ошибок\n${errors.map((e) => `  ✗ ${e}`).join('\n')}`);
    process.exit(1);
  }
  console.log('tap-check: ок');
  process.exit(0);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
