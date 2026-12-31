// SPDX-License-Identifier: Apache-2.0
// Reuses the app's own vector people and mountain artwork.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { F } from '../../src/lib/ui/art/figures.js';
import { L } from '../../src/lib/ui/art/lands.js';

const font = await readFile(
	'node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2'
);
const mountain = L.peak({
	x: 780,
	y: 93,
	base: 382,
	left: 310,
	right: 285,
	seed: 8,
	tones: ['#ffcc89', '#f4a66f', '#dd7955', '#be5b48'],
	snow: ['#fff6df', '#f7d1a7'],
	cap: 0.3
});
const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
<rect width="1024" height="500" fill="#ffd18a"/>
<circle cx="899" cy="106" r="60" fill="#fff0ca"/>
${mountain}
<path d="M0 357C190 333 350 365 488 337S799 332 1024 303V500H0Z" fill="#e9915e"/>
<path d="M0 404C185 365 326 404 520 374S833 391 1024 345V500H0Z" fill="#a94545"/>
<path d="M0 457C223 409 326 454 516 421S846 421 1024 390V500H0Z" fill="#502238"/>
<path d="M0 460C223 412 326 457 516 424S846 424 1024 393" fill="none" stroke="#ffe0a6" stroke-width="8"/>
<g transform="translate(610 370) scale(1.35)">${F.rider('steady', 'woman')}</g>
<g transform="translate(824 391) scale(1.24)">${F.runner('man')}</g>
</svg>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: Figtree; src: url(data:font/woff2;base64,${font.toString('base64')}); font-weight: 100 900; }
* { box-sizing: border-box }
html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden }
body { background: #ffd18a; color: #381b28; font-family: Figtree, sans-serif }
svg { position: absolute; inset: 0 }
.copy { position: absolute; left: 80px; top: 91px; width: 405px }
.eyebrow { font-size: 19px; font-weight: 750; letter-spacing: .03em; margin: 0 0 15px }
h1 { font-size: 57px; letter-spacing: -.045em; line-height: 1.02; margin: 0; font-weight: 800 }
.sub { margin: 23px 0 0; font-size: 21px; line-height: 1.35; font-weight: 650 }
</style></head><body>${scene}
<div class="copy">
  <p class="eyebrow">TOO MANY WATTS / RUNNING &amp; CYCLING</p>
  <h1>Training that<br>moves with you.</h1>
  <p class="sub">A plan that adapts.<br>Your progress, in perspective.</p>
</div></body></html>`;

const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
	await page.setContent(html);
	await page.evaluate(() => document.fonts.ready);
	const screenshot = await page.screenshot();
	await sharp(screenshot).removeAlpha().png().toFile('docs/play-store/feature-graphic.png');
} finally {
	await browser.close();
}
