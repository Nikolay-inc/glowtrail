// npm run store-shots — кадры и обложка для страницы игры в сторе (Google Play, App Store).
//
// Кадр = ночное небо, сверху короткая подпись шрифтом игры (Noto Sans), под ней — настоящий кадр игры:
// Vite (dev) + Playwright открывают игру с чистым сохранением из scripts/store-shots/<кадр>.json
// (формат SaveService, его пишет scripts/store-shots/make-saves.ts), ходы делаются через настоящую сцену
// (GameScene.tryPlace по решению решателя — Lumo шагает, фонари зажигаются, туман расходится), ничего
// не дорисовывается. Без отладки (?audit=1 не используется): ни тестовой рекламы, ни тестового магазина;
// согласие, награда дня и подсказки Lumo уже пройдены в сохранении.
// Обложка (feature graphic 1024×500) — рисунок иконки (scripts/icon-art.ts: Lumo с фонарём, тропа, ореол,
// светлячки) + фонари вдоль тропы + логотип «Glowtrail» шрифтом игры.
//
// Флаги:
//   --lang en|ru|uk|de|fr|es|it|pt-BR|pt-PT|pl|nl|tr   язык игры и подписей (по умолчанию en); --langs de,fr — несколько подряд
//   --device phone|tablet-7|tablet-10|iphone-6.9|ipad-13   размер кадра: phone 1080×1920 — Google Play, телефон;
//                              tablet-7 1080×1920 и tablet-10 1440×2560 — Google Play, планшеты (игра во вьюпорте 600×960
//                              и 800×1280 CSS-пикселей, кадр вписан в холст 9:16); iphone-6.9 1320×2868; ipad-13 2064×2752
//   --size WxH                 свой размер холста вместо --device
//   --view WxH                 вьюпорт игры в CSS-пикселях (по умолчанию — у устройства, иначе пропорции холста)
//   --out DIR                  папка (по умолчанию artifacts/store/android[/tablet-7|/tablet-10] для Google Play,
//                              artifacts/store/<device>; язык ≠ en — суффикс у корня: android-de/, android-de/tablet-7/)
//   --play                     все кадры Google Play разом: телефон, планшеты 7" и 10" и обложка
//   --only 1,3                 только эти кадры
//   --feature                  только обложка 1024×500 (feature-graphic.png); --all — кадры и обложка
//   --raw                      сохранить и «сырые» кадры игры без подписи (<out>/raw/)
// Порт Vite — 5198 (STORE_PORT).

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import sharp from 'sharp';
import { BG_BOTTOM, defs, firefly, glow, hero, hillAndRoad, lantern, stars } from './icon-art';

/** Языки кадров: EN/RU/UK и первые восемь новых (de, fr, es, it, pt-BR, pt-PT, pl, nl) + tr — подписи ниже. */
const SHOT_LANGS = ['en', 'ru', 'uk', 'de', 'fr', 'es', 'it', 'pt-BR', 'pt-PT', 'pl', 'nl', 'tr'] as const;
type Lang = (typeof SHOT_LANGS)[number];
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
// --langs de,fr и/или --play — несколько прогонов подряд (каждый — своим процессом с одним --lang/--device).
if (flag('langs') || args.includes('--play')) {
  const langs = flag('langs')?.split(',') ?? [flag('lang') ?? 'en'];
  const runs: string[][] = args.includes('--play')
    ? [['--device', 'phone', '--all'], ['--device', 'tablet-7'], ['--device', 'tablet-10']]
    : [args.filter((a, i) => !['--langs'].includes(a) && args[i - 1] !== '--langs')];
  const rest = args.filter((a, i) => !['--langs', '--play', '--lang', '--device', '--all', '--feature'].includes(a) && !['--langs', '--lang', '--device'].includes(args[i - 1]));
  for (const l of langs)
    for (const r of runs) {
      const res = spawnSync('npx', ['vite-node', 'scripts/store-shots.ts', '--', '--lang', l, ...(args.includes('--play') ? [...r, ...rest] : r)], { stdio: 'inherit' });
      if (res.status !== 0) process.exit(res.status ?? 1);
    }
  process.exit(0);
}
const lang = (flag('lang') ?? 'en') as Lang;
if (!(SHOT_LANGS as readonly string[]).includes(lang)) throw new Error(`--lang: ${SHOT_LANGS.join(', ')} (не ${lang})`);
/** Холст кадра, вьюпорт игры (CSS-пиксели; нет — пропорции холста) и папка по умолчанию. */
const DEVICES: Record<string, { size: [number, number]; view?: [number, number]; dir: string }> = {
  phone: { size: [1080, 1920], dir: 'android' },
  // Планшеты Google Play: 7" (Nexus 7, Galaxy Tab A7 Lite) и 10" в портрете.
  'tablet-7': { size: [1080, 1920], view: [600, 960], dir: 'android/tablet-7' },
  'tablet-10': { size: [1440, 2560], view: [800, 1280], dir: 'android/tablet-10' },
  'iphone-6.9': { size: [1320, 2868], dir: 'iphone-6.9' },
  'ipad-13': { size: [2064, 2752], dir: 'ipad-13' },
};
const device = flag('device') ?? 'phone';
const size = flag('size');
if (!size && !DEVICES[device]) throw new Error(`--device: ${Object.keys(DEVICES).join(', ')}`);
const [OW, OH] = size ? size.split('x').map(Number) : DEVICES[device].size;
const VIEW = flag('view')?.split('x').map(Number) ?? (size ? undefined : DEVICES[device].view);
// Папка: язык — суффиксом у корня устройства (artifacts/store/android-de/, …/android-de/tablet-7/).
const outDir = () => {
  const base = size ? size : DEVICES[device].dir;
  if (lang === 'en') return `artifacts/store/${base}`;
  const [root, ...rest] = base.split('/');
  return `artifacts/store/${[`${root}-${lang}`, ...rest].join('/')}`;
};
const OUT = flag('out') ?? outDir();
const only = flag('only')?.split(',').map(Number);
const wantFeature = args.includes('--feature') || args.includes('--all');
const wantShots = !args.includes('--feature') || args.includes('--all');
const PORT = Number(process.env.STORE_PORT) || 5198;

/** Подписи кадров (короткие, без призывов и «лучшая»). Название мира — как в игре (i18n world.peaks). */
const CAPTIONS: Record<Lang, string[]> = {
  en: ['Light the path', 'A new rule every few levels', 'Grow your village', 'Dress up Lumo', 'No timers, no stress', 'Icy Peaks await'],
  ru: ['Освети тропу', 'Новое правило каждые несколько уровней', 'Отстрой свою деревню', 'Наряди Lumo', 'Без таймеров и спешки', 'Впереди — Ледяные вершины'],
  uk: ['Освітли стежку', 'Нове правило кожні кілька рівнів', 'Відбудуй своє село', 'Вбери Lumo', 'Без таймерів і поспіху', 'Попереду — Крижані вершини'],
  de: ['Erleuchte den Pfad', 'Alle paar Level eine neue Regel', 'Bau dein Dorf auf', 'Style deinen Lumo', 'Ohne Timer, ohne Eile', 'Auf zu den {peaks}'],
  fr: ['Éclaire le chemin', 'Une nouvelle règle tous les quelques niveaux', 'Rebâtis ton village', 'Habille Lumo', 'Sans chrono ni stress', 'Cap sur les {peaks}'],
  es: ['Ilumina el camino', 'Una regla nueva cada pocos niveles', 'Reconstruye tu aldea', 'Viste a Lumo', 'Sin temporizadores ni prisas', 'Rumbo a los {peaks}'],
  it: ['Illumina il sentiero', 'Una nuova regola ogni pochi livelli', 'Ricostruisci il tuo villaggio', 'Vesti Lumo', 'Niente timer, niente fretta', 'Verso le {peaks}'],
  'pt-BR': ['Ilumine o caminho', 'Uma regra nova a cada poucas fases', 'Reconstrua sua vila', 'Vista o Lumo', 'Sem cronômetro, sem pressa', 'Rumo aos {peaks}'],
  'pt-PT': ['Ilumina o caminho', 'Uma regra nova a cada poucos níveis', 'Reconstrói a tua aldeia', 'Veste o Lumo', 'Sem cronómetros nem pressa', 'Rumo aos {peaks}'],
  pl: ['Rozświetl ścieżkę', 'Nowa zasada co kilka poziomów', 'Odbuduj swoją wioskę', 'Ubierz Lumo', 'Bez timerów i pośpiechu', 'Czas na {peaks}'],
  nl: ['Verlicht het pad', 'Om de paar levels een nieuwe regel', 'Bouw je dorp op', 'Kleed Lumo aan', 'Geen timers, geen haast', 'Op naar de {peaks}'],
  tr: ['Yolu aydınlat', 'Birkaç bölümde bir yeni kural', 'Köyünü yeniden kur', 'Lumo’yu giydir', 'Zamanlayıcı yok, acele yok', 'Sırada {peaks} var'],
};
/** Подзаголовок на обложке (название игры в сторе — «Glowtrail: Light the Path»). */
const TAGLINE: Record<Lang, string> = {
  en: 'Light the Path', ru: 'Освети тропу', uk: 'Освітли стежку', de: 'Erleuchte den Pfad', fr: 'Éclaire le chemin', es: 'Ilumina el camino',
  it: 'Illumina il sentiero', 'pt-BR': 'Ilumine o caminho', 'pt-PT': 'Ilumina o caminho', pl: 'Rozświetl ścieżkę', nl: 'Verlicht het pad', tr: 'Yolu aydınlat',
};

/** {peaks} в подписи — название мира из перевода игры (world.peaks), чтобы совпадало с картой. */
const caption = (i: number) => {
  const c = CAPTIONS[lang][i];
  if (!c.includes('{peaks}')) return c;
  const tbl = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
  return c.replace('{peaks}', tbl['world.peaks']);
};

/** Как получить кадр: уровень (номер, сколько ходить) или экран (сцена Phaser и её данные). */
interface Shot {
  id: string;
  level?: number;
  /** Ходы по решению: остановиться, когда горят все фонари / столько костров / за столько ходов до конца / после стольких ходов. */
  play?: { lanterns?: boolean; fires?: number; before?: number; steps?: number };
  scene?: string;
  data?: object;
  /** Сколько ждать после хода/открытия, мс (анимации, Lumo доходит до конца дороги). */
  settle?: number;
}
const SHOTS: Shot[] = [
  { id: '01-valley', level: 10, play: { lanterns: true } },
  // Лес: после кольца-телепорта, пока туман ещё скрывает низ поля.
  { id: '02-forest', level: 47, play: { steps: 7 } },
  { id: '03-village', scene: 'Village', data: { district: 'valley' }, settle: 2500 },
  { id: '04-wardrobe', scene: 'Shop', data: { tab: 'wardrobe', part: 'outfit' }, settle: 1800 },
  { id: '05-map', settle: 2200 },
  // Вершина: оба костра горят, арка открыта, Lumo в шаге от неё (победный ход не делаем).
  { id: '06-peaks', level: 90, play: { before: 1 } },
];

// ---------------------------------------------------------------------------
// Общее: шрифт игры и небо

// Те же @font-face, что в игре (src/assets/fonts.css: наборы с unicode-range, Georgian и Armenian — свои семейства),
// шрифты — встроенными data-URL.
const fontCss = [...readFileSync('src/assets/fonts.css', 'utf8').matchAll(/@font-face\s*\{([^}]*)\}/g)]
  .map(([, body]) => {
    const file = /url\('\.\/fonts\/([^']+)'\)/.exec(body)![1];
    const b64 = readFileSync(`src/assets/fonts/${file}`).toString('base64');
    return `@font-face{${body.replace(/url\('[^']+'\)/, `url(data:font/woff2;base64,${b64})`)}}`;
  })
  .join('\n');

/** Ночное небо w×h: градиент как у иконки и сцен игры, звёзды, лёгкое сияние сверху. */
function skySvg(w: number, h: number, seed = 11): string {
  const k = w / 1080;
  const aurora = (y: number, amp: number, color: string, op: number, sw: number) => {
    const pts = Array.from({ length: 7 }, (_, i) => [(-0.1 + i * 0.2) * w, y + Math.sin(i * 1.7 + seed) * amp]);
    const d = pts.map(([x, yy], i) => `${i ? 'L' : 'M'} ${x.toFixed(0)} ${yy.toFixed(0)}`).join(' ');
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}" filter="url(#aur)"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="nsky" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="#33278a"/><stop offset="0.45" stop-color="#1c1660"/><stop offset="1" stop-color="${BG_BOTTOM}"/>
    </linearGradient>
    <filter id="aur" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="${(28 * k).toFixed(1)}"/></filter>
    <radialGradient id="warm" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.32"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#nsky)"/>
  ${aurora(h * 0.06, 40 * k, '#5dffc8', 0.22, 70 * k)}
  ${aurora(h * 0.11, 55 * k, '#7a8bff', 0.18, 90 * k)}
  ${stars(seed, Math.round((w * h) / 9000), 0, 0, w, h, 2.2 * k)}
  <ellipse cx="${w / 2}" cy="${h * 0.2}" rx="${w * 0.6}" ry="${h * 0.12}" fill="url(#warm)"/>
</svg>`;
}

/** Снимок страницы: на загруженной машине Chromium изредка отвечает «Unable to capture screenshot» — до 3 попыток. */
async function shoot(page: Page): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await page.screenshot({ type: 'png' });
    } catch (e) {
      if (attempt >= 3) throw e;
      await page.waitForTimeout(1000 * attempt);
    }
  }
}

const dataUrl = (mime: string, buf: Buffer | string) => `data:${mime};base64,${Buffer.from(buf).toString('base64')}`;

/** Снимок HTML-страницы w×h без прозрачности (Google Play: обложка без альфа-канала). */
async function renderHtml(browser: Browser, html: string, w: number, h: number, file: string) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate('document.fonts.ready.then(() => window.__fit && window.__fit())');
  await page.waitForTimeout(150);
  const png = await shoot(page);
  await ctx.close();
  await sharp(png).flatten({ background: BG_BOTTOM }).removeAlpha().png().toFile(file);
  const m = await sharp(file).metadata();
  if (m.width !== w || m.height !== h || m.hasAlpha) throw new Error(`${file}: ${m.width}x${m.height}, альфа ${m.hasAlpha}`);
  console.log(`✓ ${file} — ${m.width}x${m.height}, ${m.channels} канала, без альфы`);
}

// ---------------------------------------------------------------------------
// Обложка 1024×500

function featureHtml(): string {
  // Сцена иконки (1024×1024) уменьшена и сдвинута влево: Lumo с фонарём — в левой трети, тропа уходит вниз.
  const k = 0.47;
  const tx = 46;
  const ty = -18;
  // Фонари на столбиках по краям тропы (в координатах иконки), ближние — крупнее.
  const posts: [number, number, number][] = [
    [540, 880, 62],
    [250, 900, 70],
    [600, 1000, 86],
  ];
  const lamps = posts
    .map(
      ([x, y, h], i) => `${glow(x, y - h * 1.15, h * 2.2, 0.85)}
      <rect x="${x - h * 0.07}" y="${y - h * 0.75}" width="${h * 0.14}" height="${h * 0.95}" rx="${h * 0.05}" fill="#0f0b2e" stroke="#ff9a3a" stroke-width="${h * 0.035}"/>
      ${lantern(x, y - h * 1.15, h * 0.62, `fp${i}`)}`,
    )
    .join('');
  const scene = `<g transform="translate(${tx} ${ty}) scale(${k})">${glow(560, 400, 620, 0.9)}${hero()}${hillAndRoad()}${lamps}
    ${firefly(150, 300, 9)}${firefly(860, 560, 8)}${firefly(330, 640, 6)}${firefly(900, 230, 6)}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
    <defs>${defs}
      <linearGradient id="fsky" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#3a2c96"/><stop offset="0.55" stop-color="#211a6e"/><stop offset="1" stop-color="${BG_BOTTOM}"/></linearGradient>
      <filter id="faur" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="22"/></filter>
    </defs>
    <rect width="1024" height="500" fill="url(#fsky)"/>
    <path d="M -40 120 C 200 60 380 150 600 90 C 780 40 900 110 1080 70" fill="none" stroke="#5dffc8" stroke-width="60" opacity="0.2" filter="url(#faur)"/>
    <path d="M -40 170 C 240 120 420 190 640 140 C 820 100 930 160 1080 130" fill="none" stroke="#7a8bff" stroke-width="70" opacity="0.16" filter="url(#faur)"/>
    ${stars(23, 110, 0, 0, 1024, 330, 1.6)}
    ${scene}
    <!-- Холм иконки кончается у x≈940 — продолжаем его до края тем же цветом. -->
    <path d="M 936 455 L 1030 468 L 1030 505 L 936 505 Z" fill="#130f38"/>
    <path d="M 936 455 L 1030 468" stroke="#ffcf7a" stroke-width="1.9" opacity="0.4"/>
    ${firefly(960, 400, 5)}${firefly(560, 450, 4)}
  </svg>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    html,body{margin:0;width:1024px;height:500px;overflow:hidden;background:${BG_BOTTOM}}
    .art{position:absolute;inset:0}
    .logo{position:absolute;left:440px;right:70px;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Noto Sans';text-align:center}
    .name{font-weight:700;font-size:100px;letter-spacing:2px;color:#fff1cc;line-height:1;text-shadow:0 0 28px rgba(255,198,92,.85),0 0 8px rgba(255,198,92,.6),0 4px 0 rgba(10,8,40,.5)}
    .tag{margin-top:18px;font-weight:700;font-size:34px;letter-spacing:3px;color:#ffd98a;text-shadow:0 0 16px rgba(255,180,70,.55)}
  </style></head><body><div class="art">${svg}</div><div class="logo"><div class="name">Glowtrail</div><div class="tag">${TAGLINE[lang]}</div></div></body></html>`;
}

// ---------------------------------------------------------------------------
// Кадры

/**
 * Раскладка кадра: полоса подписи сверху, ниже — кадр игры. Пропорции кадра — как у вьюпорта игры (планшет шире
 * телефона), без вьюпорта — как у холста; кадр не шире холста без полей.
 */
function frameLayout(w: number, h: number) {
  const capH = Math.round(h * 0.165);
  const bottom = Math.round(Math.min(w, h) * 0.06);
  const aspect = VIEW ? VIEW[0] / VIEW[1] : w / h;
  let fh = h - capH - bottom;
  let fw = Math.round(fh * aspect);
  if (fw > w - 2 * bottom) {
    fw = w - 2 * bottom;
    fh = Math.round(fw / aspect);
  }
  return { capH, fw, fh, fx: Math.round((w - fw) / 2), fy: capH, r: Math.round(Math.min(w, h) * 0.045) };
}

function shotHtml(caption: string, game: Buffer, w: number, h: number): string {
  const L = frameLayout(w, h);
  const fs = Math.round(Math.min(w, h * 0.5625) * 0.088);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${BG_BOTTOM}}
    .sky{position:absolute;inset:0}
    .cap{position:absolute;left:${Math.round(w * 0.06)}px;right:${Math.round(w * 0.06)}px;top:0;height:${L.capH}px;display:flex;align-items:center;justify-content:center}
    .cap span{font-family:'Noto Sans','Noto Sans Georgian','Noto Sans Armenian';font-weight:700;font-size:${fs}px;line-height:1.12;text-align:center;color:#fff1cc;
      text-shadow:0 0 ${Math.round(fs * 0.3)}px rgba(255,198,92,.8),0 0 ${Math.round(fs * 0.08)}px rgba(255,198,92,.6)}
    .frame{position:absolute;left:${L.fx}px;top:${L.fy}px;width:${L.fw}px;height:${L.fh}px;border-radius:${L.r}px;overflow:hidden;
      box-shadow:0 0 0 ${Math.max(2, Math.round(w / 360))}px rgba(255,214,140,.55),0 0 ${Math.round(w * 0.06)}px rgba(255,190,90,.35),0 ${Math.round(w * 0.02)}px ${Math.round(w * 0.05)}px rgba(0,0,0,.45)}
    .frame img{display:block;width:100%;height:100%}
  </style></head><body>
    <div class="sky">${skySvg(w, h)}</div>
    <div class="cap"><span id="c">${caption}</span></div>
    <div class="frame"><img src="${dataUrl('image/png', game)}"></div>
    <script>
      // Не больше двух строк и не выше полосы подписи: уменьшаем шрифт, пока не влезет.
      window.__fit = () => {
        const c = document.getElementById('c');
        let s = ${fs};
        const lines = () => Math.round(c.getBoundingClientRect().height / (s * 1.12));
        while (s > ${Math.round(fs * 0.6)} && (lines() > 2 || c.getBoundingClientRect().height > ${Math.round(L.capH * 0.8)})) { s -= 2; c.style.fontSize = s + 'px'; }
        // Две строки, а чуть мельче влезает в одну — лучше одна (без одинокого слова на второй строке).
        if (lines() === 2) {
          const two = s;
          while (s > two * 0.88 && lines() > 1) { s -= 1; c.style.fontSize = s + 'px'; }
          if (lines() > 1) { s = two; c.style.fontSize = s + 'px'; }
        }
      };
    </script>
  </body></html>`;
}

/** Сегодня (YYYY-MM-DD по местному времени) — как localDay в игре. */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function saveFor(id: string): string {
  const s = JSON.parse(readFileSync(`scripts/store-shots/${id}.json`, 'utf8'));
  // Награда дня уже забрана сегодня, сегодня уже играли — окно награды не откроется поверх кадра.
  s.profile.lastPlayDay = today();
  s.economy.daily.lastDay = today();
  s.progress.language = lang;
  return JSON.stringify(s);
}

/** Ходы в открытом уровне по решению решателя — через настоящую сцену (GameScene.tryPlace). Код страницы — строкой. */
const playJs = (plan: Shot['play']) => `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.game.scene.getScene('Game');
  const { solutionOf } = await import('/src/core/solver.ts');
  const { applyAction, signalsLit } = await import('/src/core/game.ts');
  const { lanternsLeft } = await import('/src/core/portal.ts');
  const plan = ${JSON.stringify(plan ?? {})};
  const sol = solutionOf({ ...s.state.level, allowStash: false });
  let made = 0;
  for (let k = 0; k < sol.length; k++) {
    const st = s.state;
    if (plan.lanterns && st.level.lanterns.length && lanternsLeft(st) === 0) break;
    if (plan.fires != null && signalsLit(st) >= plan.fires) break;
    if (plan.before != null && k >= sol.length - plan.before) break;
    if (plan.steps != null && k >= plan.steps) break;
    const slot = st.tray.indexOf(sol[k].kind);
    if (slot < 0) throw new Error('в лотке нет плитки ' + sol[k].kind);
    // Победный ход не делаем: на кадре — партия в разгаре.
    if (applyAction(st, { type: 'place', slot }).status !== 'playing') break;
    s.tryPlace(slot);
    made++;
    await sleep(120);
    for (let n = 0; n < 100 && s.busy; n++) await sleep(50);
    await sleep(200);
  }
  return { made, total: sol.length, road: s.state.road.length };
})()`;

async function startVite() {
  const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GLOW_NO_HMR: '1' }, detached: true });
  const stop = () => {
    try {
      if (vite.pid) process.kill(-vite.pid, 'SIGTERM');
    } catch {
      /* уже завершён */
    }
    vite.stdout.destroy();
    vite.stderr.destroy();
  };
  process.once('exit', stop);
  let err = '';
  vite.stderr.on('data', (d: Buffer) => (err += d.toString()));
  await new Promise<void>((resolve, reject) => {
    const to = setTimeout(() => reject(new Error(`vite не запустился на ${PORT}: ${err}`)), 30000);
    vite.on('exit', () => reject(new Error(`vite завершился: ${err}`)));
    vite.stdout.on('data', (d: Buffer) => {
      if (d.toString().includes('Local')) {
        clearTimeout(to);
        resolve();
      }
    });
  });
  return stop;
}

async function gameFrame(browser: Browser, shot: Shot, fw: number, fh: number): Promise<Buffer> {
  // Холст игры — до 2× от CSS (MAX_RENDER_DPR): кадр снимается в 2× и потом точно подгоняется под рамку
  // (у планшета — во вьюпорте устройства, пропорции те же).
  const [vw, vh] = VIEW ?? [Math.round(fw / 2), Math.round(fh / 2)];
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, hasTouch: false });
  const page: Page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => localStorage.setItem('glowtrail.save', s), saveFor(shot.id));
  await page.goto(`http://localhost:${PORT}/?lang=${lang}${shot.level ? `&level=${shot.level}` : ''}`);
  await page.waitForFunction('!!window.game?.scene?.getScenes && window.game.scene.getScenes(true).some((s) => s.scene.key !== "Boot")', null, { timeout: 30000 });
  if (shot.level) {
    // Карточка цели: ждём и закрываем «Старт» (Enter), как игрок.
    await page.waitForFunction('!!window.game.scene.getScene("Game")?.goalCard', null, { timeout: 30000 }).catch(async (e) => {
      const active = await page.evaluate('window.game.scene.getScenes(true).map((s) => s.scene.key).join(", ")');
      throw new Error(`${shot.id}: нет карточки цели (активны: ${active}; ошибки: ${errors.join('; ') || 'нет'}) — ${(e as Error).message}`);
    });
    await page.waitForTimeout(500);
    await page.keyboard.press('Enter');
    await page.waitForFunction('!window.game.scene.getScene("Game").goalCard', null, { timeout: 5000 });
    await page.waitForTimeout(700);
    const r = await page.evaluate(playJs(shot.play));
    console.log(`  ${shot.id}: уровень ${shot.level}, ходов ${JSON.stringify(r)}`);
    await page.waitForTimeout(shot.settle ?? 1600);
  } else {
    // Карта открывается сама (обучение пройдено); остальные экраны — со своей сцены, как из вкладок.
    await page.waitForFunction('window.game.scene.isActive("Menu")', null, { timeout: 15000 });
    await page.waitForTimeout(900);
    if (shot.scene) {
      await page.evaluate(
        `(() => { const g = window.game; for (const s of g.scene.getScenes(true)) s.scene.stop(); g.scene.start(${JSON.stringify(shot.scene)}, ${JSON.stringify(shot.data ?? {})}); })()`,
      );
      await page.waitForFunction(`window.game.scene.isActive(${JSON.stringify(shot.scene)})`, null, { timeout: 15000 });
    }
    await page.waitForTimeout(shot.settle ?? 1500);
  }
  // Поверх кадра не должно быть окон: подсказка Lumo или окно — ошибка (сохранение надо поправить).
  const overlay = await page.evaluate(`(() => {
    const out = [];
    for (const s of window.game.scene.getScenes(true)) {
      if (s.modal) out.push(s.scene.key + ': окно');
      if (s.overlay) out.push(s.scene.key + ': панель');
      if (s.tips && s.tips.current) out.push(s.scene.key + ': подсказка');
      if (s.goalCard) out.push(s.scene.key + ': карточка цели');
    }
    return out;
  })()`);
  if ((overlay as string[]).length) errors.push(`поверх кадра: ${(overlay as string[]).join(', ')}`);
  const png = await shoot(page);
  await ctx.close();
  if (errors.length) throw new Error(`${shot.id}: ${errors.join('; ')}`);
  return sharp(png).resize(fw, fh, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  if (wantFeature) await renderHtml(browser, featureHtml(), 1024, 500, `${OUT}/feature-graphic.png`);
  if (wantShots) {
    const stopVite = await startVite();
    try {
      const L = frameLayout(OW, OH);
      if (args.includes('--raw')) mkdirSync(`${OUT}/raw`, { recursive: true });
      for (const [i, shot] of SHOTS.entries()) {
        if (only && !only.includes(i + 1)) continue;
        // Тяжёлый кадр (деревня) на загруженной машине изредка не снимается («Unable to capture screenshot») — до 3 попыток.
        let frame: Buffer | undefined;
        for (let attempt = 1; !frame; attempt++) {
          frame = await gameFrame(browser, shot, L.fw, L.fh).catch((e: Error) => {
            if (attempt >= 3) throw e;
            console.log(`  ${shot.id}: повтор (${e.message.split('\n')[0]})`);
            return undefined;
          });
        }
        if (args.includes('--raw')) await sharp(frame).toFile(`${OUT}/raw/${shot.id}.png`);
        await renderHtml(browser, shotHtml(caption(i), frame, OW, OH), OW, OH, `${OUT}/${shot.id}.png`);
      }
    } finally {
      stopVite();
    }
  }
} finally {
  await browser.close();
}
// Порт освобождается не сразу — подождём, чтобы следующий запуск не упёрся в занятый порт.
await new Promise((r) => setTimeout(r, 800));
console.log(`Готово: ${OUT}/`);
process.exit(0);
