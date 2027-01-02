// SPDX-License-Identifier: Apache-2.0
// Draws the frames of the swimmer and the rower.
// Usage: node bake.mjs <swimmer|rower>             its two sheets for the app
//        node bake.mjs <swimmer|rower> look <png>  twelve large poses, to look at
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';

const [figure, what, out] = process.argv.slice(2);
/** Frames, columns, pixels per cm and quality of the sheets, and pixels per cm for a look. */
const SHEET = { swimmer: [32, 8, 2.4, 0.7, 2.9], rower: [28, 4, 1.15, 0.72, 1.35] }[figure];
if (!SHEET) throw new Error('Name a figure: swimmer or rower');
const here = (name) => new URL(name, import.meta.url);
const server = createServer((ask, answer) => {
	const name = ask.url === '/' ? 'index.html' : ask.url.slice(1);
	if (!/^[\w.-]+$/.test(name)) return answer.writeHead(404).end();
	answer.setHeader(
		'content-type',
		name.endsWith('.js') ? 'text/javascript' : name.endsWith('.html') ? 'text/html' : 'text/plain'
	);
	try {
		answer.end(readFileSync(here(name)));
	} catch {
		answer.writeHead(404).end();
	}
}).listen(0, '127.0.0.1');
const browser = await chromium.launch({
	channel: 'chromium',
	args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.ready, null, { timeout: 5000 });
const data = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
if (what === 'look') {
	const url = await page.evaluate(
		([figure, k]) => {
			const canvas = document.createElement('canvas');
			const man = window.bake(figure, 'man', 8, 4, k, 0, 0.125, 2);
			const woman = window.bake(figure, 'woman', 4, 4, k, 0.0625, 0.125, 2);
			canvas.width = man.width;
			canvas.height = man.height + woman.height;
			const c = canvas.getContext('2d');
			c.fillStyle = '#2f8fb4';
			c.fillRect(0, 0, canvas.width, canvas.height);
			c.drawImage(man, 0, 0);
			c.drawImage(woman, 0, man.height);
			return canvas.toDataURL('image/png');
		},
		[figure, SHEET[4]]
	);
	writeFileSync(out, data(url));
} else
	for (const who of ['man', 'woman']) {
		const url = await page.evaluate(
			([figure, who, [count, columns, k, quality]]) =>
				window.bake(figure, who, count, columns, k).toDataURL('image/webp', quality),
			[figure, who, SHEET]
		);
		writeFileSync(here(`../${figure}-${who}.webp`), data(url));
		console.log(who, Math.round(data(url).length / 1024), 'KB');
	}
await browser.close();
server.close();
