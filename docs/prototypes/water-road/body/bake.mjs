// SPDX-License-Identifier: Apache-2.0
// Draws the frames of the swimmer. Usage: node bake.mjs            the two sheets for the app
//                                         node bake.mjs look <png> eight large poses, to look at
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';

const [what, out] = process.argv.slice(2);
const here = (name) => new URL(name, import.meta.url);
const server = createServer((ask, answer) => {
	const name = ask.url === '/' ? 'index.html' : ask.url.slice(1);
	if (!/^[\w.]+$/.test(name)) return answer.writeHead(404).end();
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
await page.waitForFunction(() => window.ready);
const data = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
if (what === 'look') {
	const url = await page.evaluate(() => {
		const canvas = document.createElement('canvas');
		const [man, woman] = ['man', 'woman'].map((who) =>
			window.bake(who, who === 'man' ? 8 : 4, 4, 2.9, who === 'man' ? 0 : 0.0625, 0.125, 1)
		);
		canvas.width = man.width;
		canvas.height = man.height + woman.height;
		const c = canvas.getContext('2d');
		c.fillStyle = '#2f8fb4';
		c.fillRect(0, 0, canvas.width, canvas.height);
		c.drawImage(man, 0, 0);
		c.drawImage(woman, 0, man.height);
		return canvas.toDataURL('image/png');
	});
	writeFileSync(out, data(url));
} else
	for (const who of ['man', 'woman']) {
		const url = await page.evaluate(
			(who) => window.bake(who, 32, 8, 2.4).toDataURL('image/webp', 0.7),
			who
		);
		writeFileSync(here(`../swimmer-${who}.webp`), data(url));
		console.log(who, Math.round(data(url).length / 1024), 'KB');
	}
await browser.close();
server.close();
