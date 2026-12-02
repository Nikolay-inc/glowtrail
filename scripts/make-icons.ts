// Исходники иконки и заставки приложения (рисунок — scripts/icon-art.ts: Lumo с фонарём на холме, ореол,
// светящаяся тропа, светлячки). SVG → PNG через sharp, дальше `capacitor-assets generate` нарежет все
// размеры для iOS и Android (npm run icons). Заодно — favicon.svg и apple-touch-icon.png для веб-версии.
//
// Адаптивная иконка Android: фон (небо, ореол, холм, тропа, светлячки) и передний слой (Lumo с фонарём,
// обрезанный по линии холма) уменьшены одинаково, чтобы Lumo с фонарём целиком попал в безопасный круг
// (66 из 108 dp) при любой маске, а края фона были продолжением той же сцены.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { BG_BOTTOM, defs, doc, fireflies, halo, hero, heroMono, hillAndRoad, lanternMono, S, scaled, sky, stars, vignette, whiteFilter } from './icon-art';

const OUT = 'assets';
/** Центр Lumo с фонарём в рисунке и масштаб слоёв адаптивной иконки (самая дальняя точка — ≤ 0,3 размера от центра). */
const HERO_CX = 505;
const HERO_CY = 480;
const ADAPTIVE_K = 0.74;

const bigSky = (n: number) => sky(-900, -900, 2800, 2800, 0) + stars(37, n, -900, -900, 2800, 1700);

const icon = doc(`${sky()}${halo}${hero()}${hillAndRoad()}${fireflies}${vignette}`);
const foreground = doc(scaled(ADAPTIVE_K, hero(true), HERO_CX, HERO_CY));
/** Монохромный слой (Android 13+, тематические значки): тот же Lumo с фонарём, в том же месте, что передний слой. */
const monochrome = doc(scaled(ADAPTIVE_K, heroMono(), HERO_CX, HERO_CY), S, whiteFilter);
/** Значок уведомления: белый фонарь на прозрачном, почти во весь квадрат 24 dp. */
const notification = doc(lanternMono(512, 600, 500), S, whiteFilter);
const background = doc(`${scaled(ADAPTIVE_K, `${bigSky(260)}${halo}${hillAndRoad()}${fireflies}`, HERO_CX, HERO_CY)}${vignette}`);

/** Заставка 2732×2732: та же сцена мельче, по центру, название — в небе над Lumo; на телефоне видна полоса ~46% ширины. */
const SPLASH_K = 0.55;
const splash = doc(
  `${scaled(SPLASH_K, `${bigSky(520)}${halo}${hero()}${hillAndRoad()}${fireflies}`, HERO_CX, 500)}
  <text x="512" y="268" font-family="Trebuchet MS, Verdana, sans-serif" font-weight="bold" font-size="44" fill="#fff1cc" text-anchor="middle" letter-spacing="4">Glowtrail</text>`,
  2732,
);

/** favicon: без звёзд и «кисти» тропы — простые фигуры, скруглённый квадрат. */
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs>${defs}<clipPath id="round"><rect width="1024" height="1024" rx="224"/></clipPath></defs>
<g clip-path="url(#round)">
  <rect width="1024" height="1024" fill="url(#cBg)"/>
  ${halo}
  ${hero()}
  <path d="M -900 900 L 0 830 C 180 795 300 778 420 778 C 600 780 760 806 1024 866 L 1024 1024 L 0 1024 Z" fill="url(#cHill)"/>
  <path d="M 380 790 L 440 790 C 470 880 330 960 190 1024 L -20 1024 C 160 950 400 880 380 790 Z" fill="#ffe2a0"/>
</g>
</svg>`;

async function png(svg: string, file: string, flatten = false) {
  let img = sharp(Buffer.from(svg));
  if (flatten) img = img.flatten({ background: BG_BOTTOM }).removeAlpha();
  await img.png().toFile(`${OUT}/${file}`);
  console.log('✓', `${OUT}/${file}`);
}

mkdirSync(`${OUT}/src`, { recursive: true });
writeFileSync(`${OUT}/src/icon.svg`, icon);
writeFileSync(`${OUT}/src/splash.svg`, splash);
await png(icon, 'icon-only.png', true);
await png(foreground, 'icon-foreground.png');
await png(background, 'icon-background.png', true);
await png(splash, 'splash.png', true);
await png(splash, 'splash-dark.png', true);
await androidRes();
writeFileSync('public/favicon.svg', favicon);
console.log('✓ public/favicon.svg');
await sharp(`${OUT}/icon-only.png`).resize(180, 180, { kernel: 'lanczos3' }).png().toFile('public/apple-touch-icon.png');
console.log('✓ public/apple-touch-icon.png');

/**
 * Android-ресурсы, которых не делает capacitor-assets: монохромный слой иконки (те же размеры и отступ, что у
 * переднего слоя — mipmap-anydpi-v26/ic_launcher.xml), значок уведомления ic_stat_glowtrail (24 dp, белый) и
 * значок заставки SplashScreen API (Android 12+: 288 dp, видимая часть — круг 192 dp; Lumo уже в безопасном круге).
 */
async function androidRes() {
  const RES = 'android/app/src/main/res';
  if (!existsSync(RES)) return;
  const dens: [string, number][] = [['ldpi', 0.75], ['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]];
  for (const [d, k] of dens) {
    mkdirSync(`${RES}/mipmap-${d}`, { recursive: true });
    await sharp(Buffer.from(monochrome)).resize(Math.round(48 * k)).png().toFile(`${RES}/mipmap-${d}/ic_launcher_monochrome.png`);
    if (d === 'ldpi') continue;
    mkdirSync(`${RES}/drawable-${d}`, { recursive: true });
    await sharp(Buffer.from(notification)).resize(Math.round(24 * k)).png().toFile(`${RES}/drawable-${d}/ic_stat_glowtrail.png`);
  }
  mkdirSync(`${RES}/drawable-xxxhdpi`, { recursive: true });
  // Целая иконка (небо, ореол, Lumo) кругом 192 dp по центру 288 dp — на тёмном фоне заставки силуэт не теряется.
  const round = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><circle cx="${S / 2}" cy="${S / 2}" r="${S / 2}" fill="#fff"/></svg>`;
  const disc = await sharp(`${OUT}/icon-only.png`).resize(192 * 4).composite([{ input: await sharp(Buffer.from(round)).resize(192 * 4).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: 288 * 4, height: 288 * 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: disc, gravity: 'center' }])
    .png()
    .toFile(`${RES}/drawable-xxxhdpi/splash_icon.png`);
  console.log('✓', `${RES}: ic_launcher_monochrome, ic_stat_glowtrail, splash_icon`);
}
