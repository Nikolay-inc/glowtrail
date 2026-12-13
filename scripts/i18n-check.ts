// npm run i18n-check — переводы и вёрстка под любой язык:
//  1) все ключи есть во всех языках (LANGS, src/i18n/<язык>.json), подстановки совпадают, нет неиспользуемых ключей,
//     у всех данных (вещи, наборы, постройки, улучшения, миры) есть тексты, в коде нет русского текста;
//  2) Playwright открывает каждый экран и окно на псевдо-языке qps (английский +40%, акценты, [скобки])
//     на 375x667 и проверяет, что текст не выходит за свой контейнер и за экран (src/debug/audit.ts);
//     нарушения — список «экран + ключ», тогда скрипт падает. Там же: надписи с внутренним id (постройки, районы,
//     вещи, наборы, украшения) вместо названия и ключи без перевода. Скриншоты — artifacts/i18n.
//  3) пересечения и перекрытия на настоящих языках: в CI — ru, en, uk, de, fi, hu; --all-langs — все 33 языка,
//     --langs de,fr — свой список. Ещё: формы plural по Intl.PluralRules каждого языка, символы — только из шрифта.
// Флаги: --static (без браузера), --lang <язык>|qps (один проход всех экранов), --size 375x667, --only map,village,
// --all-langs, --langs de,fr, --no-qps (без псевдо-языка), --full (ещё 390/430 pt и moto g06).

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import ru from '../src/i18n/ru.json';
import { LANGS } from '../src/i18n/index';
import { SETS, WARDROBE } from '../src/core/wardrobe';
import { UPGRADES, defaultEconomy } from '../src/core/economy';
import { QUEST_KINDS } from '../src/core/questState';
import { ALL_DECOR_TYPES, BUILDINGS, DISTRICTS, STREETS_PER_DISTRICT } from '../src/core/villageData';
import { WORLDS, LEVELS } from '../src/levels/index';
import { emptySave } from '../src/save/SaveService';
import { ALL_RULES } from '../src/tutorial';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const errors: string[] = [];
const warn: string[] = [];

// ---------------------------------------------------------------------------
// 1. Ключи

/** Все языки игры — из файлов src/i18n/<язык>.json (ленивые чанки в игре читаем здесь напрямую). */
const TABLES: Record<string, Record<string, string>> = {};
for (const l of LANGS) {
  const f = `src/i18n/${l}.json`;
  if (!existsSync(f)) {
    errors.push(`${l}: нет файла ${f}`);
    continue;
  }
  TABLES[l] = JSON.parse(readFileSync(f, 'utf8'));
}
for (const f of readdirSync('src/i18n').filter((f) => f.endsWith('.json'))) {
  const l = f.replace(/\.json$/, '');
  if (!(LANGS as readonly string[]).includes(l)) errors.push(`src/i18n/${f}: языка нет в LANGS`);
}

/** Имена подстановок шаблона (с вложенными формами plural). */
function vars(s: string): string[] {
  const out: string[] = [];
  const match = (i: number) => {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === '{') d++;
      else if (s[j] === '}' && --d === 0) return j;
    }
    return -1;
  };
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') continue;
    const end = match(i);
    if (end < 0) {
      out.push('<unbalanced>');
      break;
    }
    const body = s.slice(i + 1, end);
    const pl = /^\s*(\w+)\s*,\s*plural\s*,(.*)$/s.exec(body);
    if (pl) {
      out.push(pl[1]);
      const re = /(=?\w+)\s*\{/g;
      let m: RegExpExecArray | null;
      const forms = pl[2];
      while ((m = re.exec(forms))) {
        const open = m.index + m[0].length - 1;
        let d = 0;
        let close = -1;
        for (let j = open; j < forms.length; j++) {
          if (forms[j] === '{') d++;
          else if (forms[j] === '}' && --d === 0) {
            close = j;
            break;
          }
        }
        if (close < 0) break;
        out.push(...vars(forms.slice(open + 1, close)));
        re.lastIndex = close + 1;
      }
    } else if (/^\s*\w+\s*$/.test(body)) out.push(body.trim());
    i = end;
  }
  return [...new Set(out)].sort();
}

const keys = Object.keys(ru);
for (const [lang, tbl] of Object.entries(TABLES)) {
  if (lang === 'ru') continue;
  for (const k of keys) if (!(k in tbl)) errors.push(`${lang}: нет ключа ${k}`);
  for (const k of Object.keys(tbl)) if (!(k in ru)) errors.push(`${lang}: лишний ключ ${k}`);
  for (const k of keys) {
    if (!(k in tbl)) continue;
    const a = vars(ru[k as keyof typeof ru]).join(',');
    const b = vars(tbl[k]).join(',');
    if (a !== b) errors.push(`${lang}: ${k} — подстановки {${b}} вместо {${a}}`);
  }
}

// Множественное число: в каждом {n, plural, …} — все категории Intl.PluralRules языка, которые встречаются у целых
// чисел (pl: one, few, many, other; lv: zero, one, other; sl: one, two, few, other), и ничего лишнего.
/** Категории для целых 0…10 000 (дробей в игре нет; 'many' у fr/es/it/pt — только для миллионов). */
function intCategories(lang: string): string[] {
  const pr = new Intl.PluralRules(lang);
  const out = new Set<string>();
  for (let n = 0; n <= 10000; n++) out.add(pr.select(n));
  return [...out];
}
function pluralForms(s: string): [string, string[]][] {
  const out: [string, string[]][] = [];
  const re = /\{\s*(\w+)\s*,\s*plural\s*,/g;
  let m: RegExpExecArray | null;
  const close = (str: string, i: number) => {
    let d = 0;
    for (let j = i; j < str.length; j++) {
      if (str[j] === '{') d++;
      else if (str[j] === '}' && --d === 0) return j;
    }
    return -1;
  };
  while ((m = re.exec(s))) {
    const end = close(s, m.index);
    const forms = s.slice(m.index + m[0].length, end);
    const cats: string[] = [];
    let k = 0;
    while (k < forms.length) {
      const mm = /^\s*(=?\w+)\s*\{/.exec(forms.slice(k));
      if (!mm) break;
      cats.push(mm[1]);
      const c = close(forms, k + mm[0].length - 1);
      if (c < 0) break;
      k = c + 1;
    }
    out.push([m[1], cats]);
  }
  return out;
}
const KNOWN_CATS = ['zero', 'one', 'two', 'few', 'many', 'other'];
for (const [lang, tbl] of Object.entries(TABLES)) {
  const need = intCategories(lang);
  for (const [k, v] of Object.entries(tbl)) {
    for (const [name, cats] of pluralForms(v)) {
      const miss = need.filter((c) => !cats.includes(c));
      if (miss.length) errors.push(`${lang}: ${k} — {${name}, plural} без форм ${miss.join(', ')}`);
      const bad = cats.filter((c) => !c.startsWith('=') && !KNOWN_CATS.includes(c));
      if (bad.length) errors.push(`${lang}: ${k} — неизвестные формы ${bad.join(', ')}`);
    }
    if ((v.match(/\*\*/g) ?? []).length % 2) errors.push(`${lang}: ${k} — непарная разметка **`);
  }
}

// Шрифт: каждый символ переводов есть в наборах Noto Sans из src/assets/fonts.css (unicode-range), иначе браузер
// возьмёт системный шрифт — другой рисунок и ширина. Символы, которые уже есть в ru/en (✓, стрелки), — разрешены.
const ranges = [...readFileSync('src/assets/fonts.css', 'utf8').matchAll(/unicode-range:\s*([^;]+);/g)].flatMap((m) =>
  m[1].split(',').map((r) => {
    const [a, b] = r.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(a, 16), parseInt(b ?? a, 16)] as const;
  }),
);
const covered = (cp: number) => cp < 0x20 || ranges.some(([a, b]) => cp >= a && cp <= b);
const baseChars = new Set([...Object.values(ru).join(''), ...Object.values(TABLES.en ?? {}).join('')].map((c) => c.codePointAt(0)!));
for (const [lang, tbl] of Object.entries(TABLES)) {
  const bad = new Map<string, string>();
  for (const [k, v] of Object.entries(tbl)) for (const ch of v) {
    const cp = ch.codePointAt(0)!;
    if (!covered(cp) && !baseChars.has(cp) && !bad.has(ch)) bad.set(ch, k);
  }
  for (const [ch, k] of bad) errors.push(`${lang}: символа «${ch}» (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}) нет в шрифте — ${k}`);
}

// Использование ключей: строковые литералы в коде и семейства `prefix.${id}`.
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) ? [p] : [];
  });
}
const files = walk('src');
const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const prefixes = [...code.matchAll(/`([a-z_.]+)\$\{/g)].map((m) => m[1]);
for (const k of keys) {
  const literal = code.includes(`'${k}'`) || code.includes(`"${k}"`) || code.includes(`\`${k}\``);
  if (!literal && !prefixes.some((p) => k.startsWith(p))) errors.push(`ключ не используется: ${k}`);
}
// У данных есть тексты.
const need = [
  ...WARDROBE.map((w) => `item.${w.id}`),
  ...SETS.map((s) => `set.${s.id}`),
  ...BUILDINGS.flatMap((v) => [`building.${v.id}.name`, `building.${v.id}.story`, `building.${v.id}.lit`, `bonus.${v.id}`, `resident.${v.id}`]),
  ...DISTRICTS.map((d) => `district.${d}`),
  ...DISTRICTS.filter((d) => d !== 'valley').map((d) => `district_locked_${d}`),
  ...ALL_DECOR_TYPES.flatMap((d) => [`decor.${d}`, ...[0, 1, 2, 3, 4].map((v) => `decor.${d}.${v}`)]),
  ...DISTRICTS.flatMap((d) => Array.from({ length: STREETS_PER_DISTRICT }, (_, i) => `street.${d}.${i}`)),
  ...[0, 1, 2, 3].flatMap((i) => [`street_step.${i}`, `street_step_snow.${i}`]),
  ...QUEST_KINDS.map((k) => `quest.${k}`),
  ...Object.keys(UPGRADES).flatMap((u) => [`upgrade.${u}.name`, `upgrade.${u}.descr`, `upgrade.${u}.value`]),
  ...WORLDS.map((w) => `world.${w.id}`),
  ...[...new Set(WARDROBE.map((w) => w.source))].map((s) => `source_${s}`),
];
for (const k of need) if (!(k in ru)) errors.push(`нет текста для данных: ${k}`);
// Русский текст в коде (кроме комментариев, отладочных отчётов и данных для разработчика).
const ALLOW = /src\/(editor|levels\/curve|core\/level|core\/solver|core\/economySim|core\/avatars|storage|levels\/worlds|debug|main|i18n\/storeTexts|ui\/fonts)\.ts$|src\/editor\//;
for (const f of files) {
  if (ALLOW.test(f)) continue;
  readFileSync(f, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      const noComment = line.replace(/\/\/.*$/, '').replace(/\/\*.*$/, '').replace(/^\s*\*.*$/, '');
      if (/['"`][^'"`]*[А-Яа-яЁё]/.test(noComment) && !/e\.key ===/.test(noComment)) errors.push(`русский текст в коде: ${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
    });
}
console.log(`Ключей: ${keys.length} × ${Object.keys(TABLES).length} языков.`);

// ---------------------------------------------------------------------------
// 2. Вёрстка в браузере

/** Экраны деревни для проверки перекрытий подписей на настоящих языках (в qps подписи искусственно длинные). */
const VILLAGE_VIEWS = ['village', 'village-edit', 'village-all', 'village-all-edit', 'village-forest', 'village-forest-edit', 'village-mountain-open', 'village-mountain-edit', 'village-mountain-bloom', 'village-mountain-ruins'];

/**
 * Экраны для проверки пересечений (текст на значке или кнопке, значок не по центру подложки, шрифт в окне мельче
 * 13 pt) на настоящих языках и ширинах 360, 390, 430 pt и moto g06: окна деревни, магазина, гардероба и наград,
 * карта с карточками тропы и похода, деревня во всех районах, уровень с лотком и резервом, шапка уровня со всеми
 * типами целей, карточки правил.
 */
const CLASH_VIEWS = [
  'map', 'map-modes', 'map-chest-wait', 'daily', 'trail-panel', 'trail-panel-done', 'trail-panel-freeze', 'hike-panel', 'chest-ad', 'chest-ad-wait', 'chest-ad-free',
  'almost-ad-tiles', 'almost-ad-tiles-undo', 'village-light-ad', 'shop-purchases', 'currency', 'bloom-gift', 'win-challenge', 'starter', 'buy-coins',
  'village', 'village-forest', 'village-mountain-open', 'village-restore', 'village-upgrade', 'village-building-lit', 'village-restored', 'village-upgraded',
  'village-street', 'village-decor', 'village-decor-long', 'village-cozy', 'village-quests', 'village-quests-long', 'village-bonuses', 'village-mountain-building', 'village-mountain-decor', 'village-mountain-decor-long', 'village-mountain-street',
  'win', 'win-double', 'shop-lamp', 'shop-road', 'shop-arch', 'wardrobe-hat', 'wardrobe-sets', 'wardrobe-try-coins', 'wardrobe-try-source',
  // Раунд 4: окно подтверждения покупки (с галочкой и без), окно набора, статистика на 90 уровней, профиль.
  'buy-confirm', 'buy-confirm-light', 'buy-confirm-expensive', 'buy-confirm-upgrade', 'wardrobe-set-window', 'stats-90', 'profile',
  'level-reserve', 'level-reserve-empty', 'level-header-12', 'level-header-19', 'level-header-41', 'level-header-51', 'level-header-81',
  'profile-language', 'rule-turn', 'rule-shadow', 'rule-fog', 'rule-ring', 'rule-escape', 'rule-ice', 'rule-drift', 'rule-wind', 'rule-signals', 'rule-turnbridge', 'rule-fade',
];
/**
 * Ширины проверки пересечений: 360, 390, 430 pt и moto g06 (1080×2400 при DPR 2,625 — 412×915 CSS px) — с флагом
 * --full (≈ 2 мин на проход в CI). По умолчанию (и в CI) — самая узкая ширина 360 pt: на ней налезания видны раньше всего.
 */
const CLASH_SIZES = args.includes('--full') ? ['360x780', '390x844', '430x932', '412x915'] : ['360x780'];
/**
 * Шапка карты на iPhone с чёлкой (375×812, безопасная зона 44 сверху и 34 снизу) и на 390×844: кнопки, сундук и
 * карточки режимов с бейджами не ближе 12 pt (hudClashes). Всегда (экранов мало), на псевдо-языке: у него самая
 * длинная подпись «Войти» — кнопка входа шире всего.
 */
const HUD_VIEWS = ['map', 'map-modes', 'map-chest-wait'];
const HUD_SIZES = ['375x812:44,34', '390x844'];

/**
 * Особые проходы для --only (не экраны аудита): village-tap — Playwright жмёт на рисунок и подпись построек деревни
 * и ждёт окно постройки.
 */
const PASSES = ['village-tap'];

/** Что должно быть на экране при товарах в сторе (store-ready-*): вкладка, цены, «Восстановить покупки», «Докупить». */
const MONEY_READY: Record<string, string[]> = { shop: ['tab:purchases', 'money:*', 'restore'], profile: ['restore'], 'not-enough': ['money:buy_more'] };

let layoutRuns = 0;
/**
 * Размер экрана: «375x667» или с отступами безопасной зоны телефона с чёлкой — «375x812:44,34» (сверху, снизу, CSS px;
 * в браузере env(safe-area-inset-*) всегда 0 — игра берёт их из window.__glowSafeInsets).
 */
function parseSize(size: string) {
  const [wh, safe] = size.split(':');
  const [vw, vh] = wh.split('x').map(Number);
  const [top = 0, bottom = 0] = safe ? safe.split(',').map(Number) : [];
  return { vw, vh, safe: safe ? { top, bottom } : null, tag: safe ? `${wh}-safe${top}` : wh };
}

async function layout(lang = flag('lang') ?? 'qps', only = flag('only')?.split(','), size = flag('size') ?? '375x667') {
  layoutRuns++;
  const { vw, vh, safe, tag } = parseSize(size);
  // Порт можно сменить (I18N_PORT), если 5199 занят параллельной проверкой.
  const port = Number(process.env.I18N_PORT) || 5199;
  const out = `artifacts/i18n${lang === 'qps' ? '' : `-${lang}`}${size === '375x667' ? '' : `-${tag}`}`;
  mkdirSync(out, { recursive: true });
  // Своя группа процессов: npx запускает vite дочерним процессом, и kill одного npx оставлял vite
  // жить — открытые каналы не давали скрипту завершиться (в CI шаг висел часами).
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
    vite.stdout.on('data', (d: Buffer) => {
      if (d.toString().includes('Local')) {
        clearTimeout(to);
        resolve();
      }
    });
  });
  // Сохранение для проверки: обучение пройдено, окна знакомства показаны, часть уровней и деревни, монеты.
  const save = emptySave();
  save.profile.tutorialDone = true;
  save.profile.nameAsked = true;
  save.profile.authPrompted = true;
  save.profile.name = 'Wolfeschlegelsteinhausen';
  save.profile.tipsSeen = ['intro:currency', 'undo', 'hint', 'restart', 'stash', 'turn', 'rock', 'water', 'lantern', 'side_entry', 'drag', 'turnbridge', 'fade', ...ALL_RULES.map((r) => `rule:${r}`)];
  LEVELS.slice(0, 14).forEach((l, i) => {
    save.progress.stars[l.id] = 1 + (i % 3);
    save.progress.unlocked.push(l.id);
  });
  save.economy = { ...defaultEconomy(), coinsEarned: 260, buildings: { well: 2, bakery: 1, workshop: 1, bridge: 2 }, upgrades: { stash: 0, rotate: 1, lantern: 1 } };
  save.economy.wardrobe.owned.push('hat-brim', 'outfit-jacket', 'pet-firefly', 'trail-sparks');
  // Деревня 2.0: улица и украшения, часть построек улучшена.
  save.economy.streets = { 'valley:0': 2, 'valley:1': 1 };
  save.economy.decor = { owned: ['valley:0:0', 'valley:1:2', 'valley:7:1'], placed: { 'valley:0': 0, 'valley:1': 2, 'valley:7': 1 } };
  const browser = await chromium.launch();
  // Каждая вкладка — в своём контексте (своё localStorage), с тем же сохранением для проверки.
  const openPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    // I18N_CPU_THROTTLE=4 — замедлить процессор в вкладке (как на машине CI), чтобы воспроизвести гонки сцен.
    const slow = Number(process.env.I18N_CPU_THROTTLE ?? 0);
    if (slow > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
    p.on('pageerror', (e) => errors.push(`ошибка на странице: ${e.message}`));
    p.on('console', (m) => m.text().startsWith('[audit]') && process.stdout.write(`  ${m.text()}\n`));
    await p.addInitScript((s) => localStorage.setItem('glowtrail.save', s), JSON.stringify(save));
    if (safe) await p.addInitScript((i) => ((window as unknown as { __glowSafeInsets: object }).__glowSafeInsets = i), safe);
    await p.goto(`http://localhost:${port}/?audit=1&lang=${lang}`);
    // Изредка (Vite пересобирает зависимости, машина занята) страница не успевает за 30 с — одна перезагрузка.
    const ready = () => p.waitForFunction(() => !!(window as unknown as { __audit?: unknown }).__audit, null, { timeout: 30000 });
    await ready().catch(async () => {
      process.stdout.write(`  ⟳ ${lang}: страница не открылась за 30 с — перезагрузка\n`);
      await p.reload();
      await ready();
    });
    return p;
  };
  const page = await openPage();
  const names: string[] = await page.evaluate(() => (window as unknown as { __audit: { views: string[] } }).__audit.views);
  // --only с именем, которого нет ни среди экранов аудита, ни среди особых проходов, — ошибка (раньше проход молча
  // ничего не проверял: «Экранов: 0»).
  const unknown = (only ?? []).filter((n) => !names.includes(n) && !PASSES.includes(n));
  if (unknown.length) errors.push(`--only: нет экрана ${unknown.join(', ')} (${lang} ${size}; экраны — __audit.views в src/debug/audit.ts, проходы — ${PASSES.join(', ')})`);
  const todo = names.filter((n) => !only || only.includes(n));
  // Экраны проверяются в нескольких вкладках параллельно (I18N_WORKERS, по умолчанию 3): на медленной машине CI
  // один проход по всем экранам шёл почти 10 минут. Каждый экран открывается с нуля, порядок не важен.
  const workers = Math.max(1, Math.min(Number(process.env.I18N_WORKERS ?? 3) || 1, todo.length));
  const pages = [page, ...(await Promise.all(Array.from({ length: workers - 1 }, openPage)))];
  const found: { view: string; key: string; text: string; reason: string; over: number }[] = [];
  let next = 0;
  const check = async (pg: Page, name: string) => {
    await pg.evaluate((n) => (window as unknown as { __audit: { open: (n: string) => Promise<void> } }).__audit.open(n), name);
    const v = await pg.evaluate((n) => (window as unknown as { __audit: { check: (n: string) => unknown[] } }).__audit.check(n), name);
    found.push(...(v as typeof found));
    const el = await pg.evaluate(() => (window as unknown as { __audit: { ellipsis: () => { text: string; key?: string }[] } }).__audit.ellipsis());
    for (const e of el) warn.push(`${name}: многоточие ${e.key ?? ''} «${e.text.slice(0, 60)}»`);
    // Покупки по состоянию стора (store-<empty|loading|ready>-<экран>): нет товаров — нет покупок в интерфейсе.
    const sm = /^store-(empty|loading|ready)-(.+)$/.exec(name);
    if (sm) {
      const money: string[] = await pg.evaluate(() => (window as unknown as { __audit: { money: () => string[] } }).__audit.money());
      const need = MONEY_READY[sm[2]] ?? [];
      if (sm[1] !== 'ready' && money.length) errors.push(`покупки при пустом сторе: ${name} · ${[...new Set(money)].join(', ')}`);
      if (sm[1] === 'ready') for (const n of need) if (!money.some((m) => (n.endsWith('*') ? m.startsWith(n.slice(0, -1)) : m === n))) errors.push(`нет покупок при товарах в сторе: ${name} · ${n}`);
    }
    const miss: string[] = await pg.evaluate(() => (window as unknown as { __audit: { missing: () => string[] } }).__audit.missing());
    for (const k of miss) errors.push(`нет перевода (показан ключ): ${name} · ${k}`);
    await pg.screenshot({ path: `${out}/${name}.png` });
    process.stdout.write(`  ${name}: ${(v as unknown[]).length ? `✗ ${(v as unknown[]).length}` : '✓'}\n`);
  };
  await Promise.all(
    pages.map(async (pg) => {
      while (next < todo.length) {
        const name = todo[next++];
        // Упал экран — один повтор: на медленной машине CI сцена изредка перезапускается в момент открытия окна
        // («Cannot read properties of null (reading 'add')»). Упал и повтор — пишем, какой экран, и падаем.
        await check(pg, name).catch(async (e) => {
          process.stdout.write(`  ${name}: ⟳ повтор — ${(e as Error).message.split('\n')[0]}\n`);
          await pg.waitForTimeout(1000);
          await check(pg, name).catch((e2) => {
            process.stdout.write(`  ${name}: ✗ ошибка — ${(e2 as Error).message.split('\n')[0]}\n`);
            throw e2;
          });
        });
      }
    }),
  );
  // Касания: тап по рисунку и по подписи постройки открывает окно (на телефоне камера уменьшает раскладку —
  // экранные и мировые координаты касания различаются; раньше тап принимался за свайп).
  let taps = 0;
  if (!only || only.includes('village-tap')) {
    type A = { tapTargets: (id: string, d?: string) => Promise<Record<string, { x: number; y: number } | null>>; modalOpen: () => boolean };
    for (const [id, d] of [['mill', 'valley'], ['well', 'valley'], ['lighthouse', 'valley'], ['observatory', 'forest'], ['bell-tower', 'mountain']] as const) {
      const pts = await page.evaluate(([id, d]) => (window as unknown as { __audit: A }).__audit.tapTargets(id, d), [id, d] as const);
      for (const where of ['art', 'label'] as const) {
        const p = pts[where];
        if (!p) {
          errors.push(`касание: нет ${where} у ${id}`);
          continue;
        }
        await page.mouse.click(p.x, p.y);
        taps++;
        await page.waitForTimeout(250);
        const open = await page.evaluate(() => (window as unknown as { __audit: A }).__audit.modalOpen());
        if (!open) errors.push(`касание: тап по ${where === 'art' ? 'рисунку' : 'подписи'} «${id}» не открыл окно постройки (${vw}x${vh})`);
      }
    }
    process.stdout.write(`  village-tap: проверено касаний — ${taps}\n`);
    if (!taps) errors.push(`касание: проход village-tap ничего не проверил (${vw}x${vh})`);
  }
  await browser.close();
  stopVite();
  // Порт освобождается не сразу — следующий проход запускает vite на том же порту.
  await new Promise((r) => setTimeout(r, 1500));
  // Один и тот же ключ на одном экране — одной строкой.
  const seen = new Set<string>();
  for (const f of found) {
    const id = `${f.view}|${f.key}|${f.reason}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const what: Record<string, string> = { icon: 'текст на значке', covered: 'текст на кнопке', center: 'значок не по центру подложки', font: 'шрифт мельче 13 pt', break: 'разрыв слова', hud: 'шапка карты: ближе 12 pt (с бейджами)', hudgap: 'шапка карты: облако и сундук дальше 16 pt' };
    errors.push(f.reason === 'overlap' ? `перекрытие на карте деревни: ${f.view} · ${f.key} (${f.text})` : f.reason === 'rawid' ? `id вместо названия: ${f.view} · ${f.key} «${f.text}»` : `${what[f.reason] ?? 'вёрстка'}: ${f.view} (${lang} ${size}) · ${f.key} · ${f.reason} +${f.over}px «${f.text}»`);
  }
  console.log(`Экранов: ${todo.length}${taps ? `, касаний: ${taps}` : ''}, скриншоты — ${out}/`);
}

/**
 * Языки полной проверки вёрстки. В CI (по умолчанию) — ru, en, uk и de, fi, hu: длинные составные слова, на которых
 * перенос по словам ломается раньше всего (по числу символов в коротких строках длиннее fr, it, es — +18–21 % к en,
 * их ширину с запасом перекрывает qps, +40 %, на всех экранах). Так шаг CI держится в ~20 мин. Все 33 языка — локально:
 * --all-langs.
 */
const CI_LANGS = ['ru', 'en', 'uk', 'de', 'fi', 'hu'];
const LAYOUT_LANGS = flag('langs')?.split(',') ?? (args.includes('--all-langs') ? [...LANGS] : CI_LANGS);

if (!args.includes('--static')) {
  // --no-qps — без прохода псевдо-языка и касаний (только настоящие языки — для локальной проверки новых переводов).
  if (!args.includes('--no-qps')) await layout();
  // Без --lang/--only: ещё карта деревни на настоящих языках — подписи и ценники не под соседними постройками;
  // касания на высоком экране; пересечения на 360 pt (с --full — ещё 390 / 430 pt и moto g06).
  if (!flag('lang') && !flag('only')) {
    for (const l of LAYOUT_LANGS) await layout(l, VILLAGE_VIEWS);
    // Касания — и на высоком экране: там камера сдвигает раскладку, и экранные координаты касания расходятся с мировыми.
    if (!args.includes('--no-qps')) await layout('qps', ['village-tap'], '390x844');
    for (const l of LAYOUT_LANGS) for (const sz of CLASH_SIZES) await layout(l, CLASH_VIEWS, sz);
    for (const sz of HUD_SIZES) await layout('qps', HUD_VIEWS, sz);
  } else if (flag('only') && !flag('lang') && (flag('langs') || args.includes('--all-langs'))) {
    // --only вместе с --langs/--all-langs: эти экраны на каждом языке и размере (--size или размеры пересечений).
    const only = flag('only')!.split(',');
    for (const l of LAYOUT_LANGS) for (const sz of flag('size') ? [flag('size')!] : CLASH_SIZES) await layout(l, only, sz);
  }
  // Ни одного прохода (например, --only с --no-qps без --langs) — ошибка, а не «всё в порядке».
  if (!layoutRuns) errors.push('не проверено ни одного экрана: --only с --no-qps — добавь --langs или --lang');
}
for (const w of warn) console.log(`⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.log(`✗ ${e}`);
  console.log(`\n✗ i18n-check: ${errors.length} ошибок`);
  process.exit(1);
}
console.log('✓ i18n-check: всё в порядке');
process.exit(0);
