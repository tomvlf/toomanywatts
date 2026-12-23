// SPDX-License-Identifier: Apache-2.0
// Walks every coach page prototype through four tasks on a phone, a small phone and a desktop:
// today's ride without scrolling, Saturday's ride, a check-in with sore legs, and changing the
// goal. Counts the taps, then opens every situation and goal, and reports script errors, sideways
// overflow, small targets and low-contrast text. Page 11 also gets its road pulled and its popup
// turned to other weeks.
// Usage: node check.mjs <screenshot folder> [page number ...]
import { chromium } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [out, ...only] = process.argv.slice(2);
if (!out) {
	console.error('Usage: node check.mjs <folder for screenshots>');
	process.exit(2);
}
const here = new URL('.', import.meta.url);
const pages = readdirSync(fileURLToPath(here))
	.filter((f) => /^\d+-.*\.html$/.test(f))
	.filter((f) => !only.length || only.includes(f.split('-')[0]))
	.sort((a, b) => parseInt(a) - parseInt(b));
const VIEWS = {
	phone: { width: 390, height: 844 },
	small: { width: 360, height: 640 },
	desktop: { width: 1360, height: 850 }
};

const inspect = () => {
	const found = [];
	const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
	if (document.documentElement.scrollWidth > innerWidth + 1)
		found.push(`overflow ${document.documentElement.scrollWidth}`);
	for (const el of root.querySelectorAll('*')) {
		const box = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (!box.width || style.visibility === 'hidden' || el.closest('.sr')) continue;
		const name = (el.ariaLabel || el.textContent).trim().slice(0, 24);
		if (el.matches('button, a, input') && !el.disabled && (box.height < 43.5 || box.width < 31))
			found.push(`small ${Math.round(box.width)}x${Math.round(box.height)} "${name}"`);
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own) continue;
		if (
			el.scrollWidth > el.clientWidth + 2 &&
			style.display !== 'inline' &&
			style.overflow !== 'visible'
		)
			found.push(`clipped "${name}"`);
		if (parseFloat(style.fontSize) < 12.9) found.push(`tiny ${style.fontSize} "${name}"`);
	}
	return [...new Set(found)];
};

/** Where every visible piece of text is, in what colour, and what contrast it needs. */
const texts = () => {
	const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
	const list = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const node = walker.currentNode;
		const el = node.parentElement;
		if (!node.textContent.trim() || el.closest('script, style, .sr, :disabled')) continue;
		const range = document.createRange();
		range.selectNodeContents(node);
		const style = getComputedStyle(el);
		if (style.visibility === 'hidden') continue;
		for (const box of range.getClientRects()) {
			const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
			if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) continue;
			const top = document.elementFromPoint(x, y);
			const reachable = style.pointerEvents !== 'none' && !el.closest('svg');
			if (reachable && top && !el.contains(top) && !top.contains(el)) continue;
			const size = parseFloat(style.fontSize);
			list.push({
				name: node.textContent.trim().slice(0, 24),
				color: el.closest('svg') ? style.fill : style.color,
				need: size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.5,
				box: [box.x, box.y, box.width, box.height].map(Math.round)
			});
		}
	}
	return list;
};
/** Runs in an empty page: reads the pixels behind each text from a picture without the text. */
const contrast = async ({ png, list }) => {
	const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
	const canvas = new OffscreenCanvas(image.width, image.height);
	const pen = canvas.getContext('2d', { willReadFrequently: true });
	pen.drawImage(image, 0, 0);
	const lum = (r, g, b) =>
		[r, g, b]
			.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
			.reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
	const dot = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
	const found = [];
	for (const { name, color, need, box } of list) {
		const [x, y, w, h] = box;
		if (w < 2 || h < 2) continue;
		dot.fillStyle = color;
		dot.fillRect(0, 0, 1, 1);
		const ink = lum(...dot.getImageData(0, 0, 1, 1).data);
		const { data } = pen.getImageData(x, y, w, h);
		const ratios = [];
		for (let i = 0; i < data.length; i += 4 * 7) {
			const paper = lum(data[i], data[i + 1], data[i + 2]);
			ratios.push((Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05));
		}
		// The worst twentieth decides, so a stray pixel of an outline does not.
		const worst = ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 20)];
		if (worst < need) found.push(`contrast ${worst.toFixed(1)} "${name}"`);
	}
	return [...new Set(found)];
};

async function walk(browser, file, view) {
	const n = parseInt(file);
	const context = await browser.newContext({ viewport: VIEWS[view], reducedMotion: 'reduce' });
	const page = await context.newPage();
	const lab = await context.newPage();
	await page.bringToFront();
	page.setDefaultTimeout(3000);
	const issues = new Set();
	page.on('pageerror', (e) => issues.add(`error ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && issues.add(`console ${m.text()}`));
	const look = async (name) => {
		const found = await page.evaluate(inspect);
		await page.screenshot({ path: `${out}/${n}-${view}-${name}.png` });
		const list = await page.evaluate(texts);
		const hide = await page.addStyleTag({
			content:
				'* { -webkit-text-fill-color: transparent !important } svg text { fill: transparent !important }'
		});
		const png = (await page.screenshot()).toString('base64');
		await hide.evaluate((style) => style.remove());
		found.push(...(await lab.evaluate(contrast, { png, list })));
		found.forEach((x) => issues.add(`${name}: ${x}`));
	};
	const open = async (query = '') => {
		await page.goto(new URL(file, here).href + query, { waitUntil: 'load' });
		await page.waitForTimeout(150);
	};
	let taps = 0;
	const tap = async (selector) => {
		await page.locator(selector).filter({ visible: true }).first().click();
		taps++;
		await page.waitForTimeout(260);
	};
	const sees = (selector, text) =>
		page.locator(selector).filter({ hasText: text, visible: true }).first().waitFor();
	const wide = view === 'desktop';
	// On a phone these two keep the week in a popup.
	const popup = [2, 11].includes(n) && !wide;
	const saturday = '[data-d="5"]:not(.card)';
	const tasks = {
		// Today's ride and its button, on the screen as it opens.
		today: async () => {
			if (n === 9) await tap('#skip');
			await sees('h2, h1', 'Hard ride');
			const box = await page.locator('.go', { hasText: 'Start' }).first().boundingBox();
			const floor = VIEWS[view].height - (wide ? 0 : 64);
			if (!box || box.y < 0 || box.y + box.height > floor + 1)
				throw new Error('Start is off screen');
			await page.locator('.go', { hasText: 'Start' }).first().click();
			await sees('.toast', 'recorder');
			await page.locator('.toast').evaluate((box) => box.remove());
		},
		saturday: async () => {
			const before = {
				3: ['[data-z="week"]'],
				5: ['.stop.now'],
				9: ['#skip', '#week']
			};
			for (const step of popup ? ['#up'] : (before[n] ?? [])) await tap(step);
			if (![3, 7].includes(n)) await tap(saturday);
			await sees(n === 3 || n === 7 ? saturday : 'dialog, .card, .open, .do', /long ride/i);
			await sees('body', /2 h 30/);
		},
		sore: async () => {
			if (n === 9) {
				for (const answer of [2, 3, 2, 6]) await tap(`.scale [data-n="${answer}"]`);
			} else {
				if (popup) await tap('#up');
				await tap('[data-do="feel"]');
				for (const [key, answer] of [
					['sleep', 2],
					['fatigue', 3],
					['stress', 2],
					['soreness', 6]
				])
					await tap(`label:has([name="${key}"][value="${answer}"])`);
				await look('questions');
				await tap('.sheet form .go');
				if (popup) await page.keyboard.press('Escape');
			}
			await sees('.warn', 'Soreness 6 of 7');
		},
		change: async () => {
			await tap('[data-do="plan"]');
			await sees('dialog .row', 'Change goal or days');
			await page.keyboard.press('Escape');
			if (await page.locator('dialog[open]').count()) throw new Error('Escape does not close');
		}
	};
	if (n === 11)
		tasks.pull = async () => {
			const under = (text) => sees('.stop.here', text);
			await under('Week 7');
			const x = wide ? 420 : 330;
			await page.mouse.move(x, 215);
			await page.mouse.down();
			await page.mouse.move(x, 330, { steps: 8 });
			await page.mouse.up();
			await under(/Week (8|9)/);
			await look('pulled');
			await page.locator('#pull').focus();
			for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
			await under('Gran fondo');
			await look('goal');
			await tap('#back');
			await under('Week 7');
			if (!wide) await tap('#up');
			await tap('[data-by="-1"]');
			await sees(wide ? '.side h2' : '#sheet-title', 'Week 6');
			await under('Week 6');
		};
	const counts = [];
	for (const [name, task] of Object.entries(tasks)) {
		taps = 0;
		try {
			await open();
			await task();
			counts.push(`${name} ${taps}`);
		} catch (e) {
			issues.add(`${name}: FAILED ${e.message.split('\n').slice(0, 2).join(' | ')}`);
		}
		await look(name);
	}
	const looks = ['done', 'rest', 'held'].map((s) => `state=${s}`);
	looks.push(
		...['century', 'holiday-rides', 'mountain-stage-5'].map((g) => `goal=${g}`),
		'theme=dark'
	);
	for (const query of looks) {
		await open(`?${query}`);
		await look(query.split('=')[1]);
	}
	await context.close();
	return `${file} ${view}: ${counts.join(', ')}${issues.size ? `\n   ${[...issues].join('\n   ')}` : ', clean'}`;
}
const browser = await chromium.launch();
const jobs = pages.flatMap((f) => Object.keys(VIEWS).map((view) => [f, view]));
const results = [];
await Promise.all(
	Array.from({ length: 6 }, async () => {
		for (let job; (job = jobs.shift());) results.push(await walk(browser, ...job));
	})
);
await browser.close();
console.log(results.sort((a, b) => parseInt(a) - parseInt(b)).join('\n'));
if (results.some((line) => !line.endsWith('clean'))) process.exitCode = 1;
