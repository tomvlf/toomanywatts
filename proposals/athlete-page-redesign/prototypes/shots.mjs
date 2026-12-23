// SPDX-License-Identifier: Apache-2.0
// Screenshot probe for the athlete-page prototypes. Serves nothing itself: run it while a
// static server hosts this folder, e.g.
//   cd proposals/athlete-page-redesign/prototypes && python3 -m http.server 8123 &
//   node shots.mjs
// Writes 390x844 PNGs into shots/ and prints any console/page errors it saw.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE ?? 'http://127.0.0.1:8123/';
const files = [
	'p01-today-first.html',
	'p02-season-ribbon.html',
	'p03-instrument-panel.html',
	'p04-morning-letter.html',
	'p05-bento.html',
	'p06-career-card.html',
	'p07-night-cockpit.html',
	'p08-chart-first.html',
	'p09-split-rail.html',
	'p10-one-pager.html',
	'index.html'
];

mkdirSync('shots', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => {
	if (m.type() === 'error') errors.push(`${page.url()}: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`${page.url()}: ${e}`));

for (const f of files) {
	await page.goto(base + f, { waitUntil: 'networkidle' });
	await page.waitForTimeout(400);
	await page.screenshot({ path: `shots/${f.replace('.html', '.png')}` });
	console.log('shot', f);
}
// one desktop-width shot of the split rail and the gallery
await page.setViewportSize({ width: 1280, height: 900 });
for (const f of ['p09-split-rail.html', 'index.html']) {
	await page.goto(base + f, { waitUntil: 'networkidle' });
	await page.waitForTimeout(400);
	await page.screenshot({ path: `shots/${f.replace('.html', '')}-desktop.png` });
	console.log('shot', f, '(desktop)');
}

await browser.close();
if (errors.length) {
	console.log('--- console/page errors ---');
	for (const e of errors) console.log(e);
	process.exitCode = 1;
} else {
	console.log('no console or page errors');
}
