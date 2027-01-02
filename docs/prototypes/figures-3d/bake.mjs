// SPDX-License-Identifier: Apache-2.0
// Draws the pictures of the people and the cat.
// Usage: node bake.mjs <figure>             its sheets: a man and a woman, or the cat
//        node bake.mjs <figure> look <png>  large poses, to look at
// Figures that move: swimmer, rower, cyclist, runner, tail. That stand still: ride, run, swim, row, cat.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';

const [figure, what, out] = process.argv.slice(2);
/** One picture, for a figure that stands still. */
const STILL = [1, 1, 7, 0.92, 5];
/** Frames, columns, pixels per cm and quality of the sheets, and pixels per cm for a look. */
const SHEET = {
	swimmer: [32, 8, 2.4, 0.7, 2.9],
	rower: [28, 4, 1.15, 0.72, 1.35],
	cyclist: [24, 8, 2.4, 0.8, 4],
	runner: [24, 8, 2.4, 0.8, 4],
	cat: [2, 2, 6, 0.9, 9],
	tail: [24, 8, 5, 0.8, 9],
	ride: STILL,
	run: STILL,
	swim: STILL,
	row: STILL
}[figure];
/** Seen from the side: one sharp picture that stands still, and small ones for while it moves. */
const side = figure?.startsWith('side-');
if (!SHEET && !side) throw new Error('Name a figure, such as swimmer or ride');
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
if (side) {
	const list = what === 'look' ? ['man', 'woman'] : what ? [what] : ['man', 'woman'];
	for (const who of list) {
		const [url, moves] = await page.evaluate(
			([figure, who, look]) => {
				const { still, moving } = window.FIGURES[figure];
				const one = window.bake(figure, who, 1, 1, look ? 3.6 : 4.6, still, 0, look ? 2 : 3);
				const url = one.toDataURL('image/webp', 0.86);
				if (look || !moving) return [url];
				// Twelve moments that begin with the one that stands still.
				const many = window.bake(figure, who, 12, 4, moving, still, 1 / 12, 2);
				return [url, many.toDataURL('image/webp', 0.62)];
			},
			[figure, who, what === 'look']
		);
		writeFileSync(
			what === 'look' ? out.replace('.', `-${who}.`) : here(`${figure}-${who}.webp`),
			data(url)
		);
		if (moves) writeFileSync(here(`${figure}-${who}-moves.webp`), data(moves));
		console.log(
			figure,
			who,
			...[url, moves].filter(Boolean).map((u) => Math.round(data(u).length / 1024)),
			'KB'
		);
	}
} else if (what === 'look') {
	const url = await page.evaluate(
		([figure, k, still]) => {
			const canvas = document.createElement('canvas');
			const man = window.bake(figure, 'man', still ? 1 : 8, still ? 1 : 4, k, 0, 0.125, 2);
			const woman = window.bake(figure, 'woman', still ? 1 : 4, still ? 1 : 4, k, 0.0625, 0.125, 2);
			canvas.width = man.width;
			canvas.height = man.height + woman.height;
			const c = canvas.getContext('2d');
			c.fillStyle = '#2f8fb4';
			c.fillRect(0, 0, canvas.width, canvas.height);
			c.drawImage(man, 0, 0);
			c.drawImage(woman, 0, man.height);
			return canvas.toDataURL('image/png');
		},
		[figure, SHEET[4], SHEET === STILL]
	);
	writeFileSync(out, data(url));
} else
	for (const who of ['cat', 'tail'].includes(figure) ? ['sits'] : ['man', 'woman']) {
		const url = await page.evaluate(
			([figure, who, [count, columns, k, quality]]) =>
				window.bake(figure, who, count, columns, k).toDataURL('image/webp', quality),
			[figure, who, SHEET]
		);
		writeFileSync(here(`${figure}-${who}.webp`), data(url));
		console.log(who, Math.round(data(url).length / 1024), 'KB');
	}
await browser.close();
server.close();
