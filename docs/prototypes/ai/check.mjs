// SPDX-License-Identifier: Apache-2.0
// Walks the five AI prototypes on a phone, a small phone and a desktop: say you can't train on
// Saturday and save it, undo that, ask why Saturday's ride faded, see what was sent, type a question,
// and every moment without AI. Counts taps; reports script errors, sideways overflow, small targets,
// clipped, tiny, overlapping and low-contrast text.
// Usage: node check.mjs <screenshot folder> [page number ...]
import { chromium } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const [out, ...only] = process.argv.slice(2);
if (!out) {
	console.error('Usage: node check.mjs <folder for screenshots>');
	process.exit(2);
}
const here = new URL('.', import.meta.url);
const pages = readdirSync(fileURLToPath(here))
	.filter((f) => /^\d-.*\.html$/.test(f))
	.filter((f) => !only.length || only.includes(f[0]))
	.sort();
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
		if (el.matches('button, a, input') && !el.disabled && (box.height < 43.5 || box.width < 24))
			found.push(`small ${Math.round(box.width)}x${Math.round(box.height)} "${name}"`);
		if (el.closest('.toast')) continue;
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own) continue;
		if (
			el.scrollWidth > el.clientWidth + 2 &&
			style.display !== 'inline' &&
			style.overflow !== 'visible' &&
			style.webkitLineClamp === 'none'
		)
			found.push(`clipped "${name}"`);
		if (!el.closest('svg') && parseFloat(style.fontSize) < 12.9)
			found.push(`tiny ${style.fontSize} "${name}"`);
	}
	// Two texts drawn over each other.
	const texts = [...root.querySelectorAll('h1, h2, b, strong, dt, dd, small, button > span')]
		.filter(
			(el) =>
				el.checkVisibility?.({ visibilityProperty: true }) &&
				!el.closest('.sr, svg, .hand, .toast, [aria-hidden="true"]') &&
				el.textContent.trim()
		)
		.map((el) => [el, el.getBoundingClientRect()])
		.filter(([, b]) => b.width && b.top < innerHeight && b.bottom > 0);
	for (const [i, [a, p]] of texts.entries())
		for (const [b, q] of texts.slice(i + 1)) {
			if (a.contains(b) || b.contains(a) || a.closest('.item') !== b.closest('.item')) continue;
			const wide = Math.min(p.right, q.right) - Math.max(p.left, q.left);
			const high = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
			const top = (el, box) =>
				el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
			if (!top(a, p) || !top(b, q)) continue;
			if (
				wide > 4 &&
				high > 8 &&
				document.elementFromPoint(p.x + p.width / 2, p.y + p.height / 2)?.closest('dialog') ===
					a.closest('dialog')
			)
				found.push(
					`overlap "${a.textContent.trim().slice(0, 16)}" / "${b.textContent.trim().slice(0, 16)}"`
				);
		}
	return [...new Set(found)];
};

/** Where every visible piece of text is, in what colour, and what contrast it needs. */
const texts = () => {
	const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
	const list = [];
	const toast = document.querySelector('.toast')?.getBoundingClientRect();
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
			// Half under a bar or cut by a scroller: you scroll to read it.
			const cut = [box.top + 3, box.bottom - 3].some((edge) => {
				const at = document.elementFromPoint(x, edge);
				return at && !el.contains(at) && !at.contains(el);
			});
			if (cut && !el.closest('svg') && style.pointerEvents !== 'none') continue;
			const card = document.elementFromPoint(x, y)?.closest('.card, .hint, .ans, .app-nav, .toast');
			if (card && !card.contains(el)) continue;
			const top = document.elementFromPoint(x, y);
			// The "Saved" message covers things for a few seconds, on purpose.
			if (
				toast &&
				!el.closest('.toast') &&
				box.right > toast.left &&
				box.left < toast.right &&
				box.bottom > toast.top &&
				box.top < toast.bottom
			)
				continue;
			if (el.closest('[inert], .asking .dimmed, .asking.picked .on:not(.lit)')) continue;
			if (el.closest('[aria-hidden="true"]') && !el.closest('svg')) continue;
			if (
				style.pointerEvents !== 'none' &&
				!el.closest('svg') &&
				top &&
				!el.contains(top) &&
				!top.contains(el)
			)
				continue;
			const size = parseFloat(style.fontSize);
			list.push({
				name: node.textContent.trim().slice(0, 24),
				color: el.closest('svg') ? style.fill : style.color,
				need: size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.5,
				// Turned text only fills the middle of its box.
				box: (el.closest('svg')
					? [box.x + box.width / 4, box.y + box.height / 4, box.width / 2, box.height / 2]
					: [box.x, box.y, box.width, box.height]
				).map(Math.round)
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

const FADE = 'You started too fast.';
/** How each page reaches the same place. A string is a tap; a pair fills a field and presses Enter. */
const WAYS = {
	1: { away: ['[data-ask="away"]'], keep: '[data-keep]', fade: ['[data-ask="fade"]'], type: [] },
	2: { away: ['[data-ask="away"]'], keep: '[data-keep]', fade: null, type: [] },
	3: {
		away: ['[data-tab="coach"]', '#ask', '[data-on="week"]', '[data-q="away"]'],
		keep: '[data-keep]',
		fade: ['#ask', '[data-on="power"]', '[data-q="fade"]'],
		type: ['#ask', '[data-on="ride"]']
	},
	4: {
		away: ['[data-to="away"]', '[data-d="5"]', '[data-days]'],
		keep: '[data-keep]',
		fade: ['[data-to="type"]', '[data-to="ask:fade"]'],
		type: ['[data-to="type"]']
	},
	5: { away: ['[data-q="away"]'], keep: '[data-keep]', fade: ['[data-q="fade"]'], type: [] }
};

async function walk(browser, file, view) {
	const n = +file[0];
	const way = WAYS[n];
	const context = await browser.newContext({
		viewport: VIEWS[view],
		reducedMotion: 'reduce',
		hasTouch: view !== 'desktop'
	});
	const page = await context.newPage();
	const lab = await context.newPage();
	await page.bringToFront();
	page.setDefaultTimeout(4000);
	const issues = new Map();
	const add = (text, where = '') => issues.set(text, [...(issues.get(text) ?? []), where]);
	page.on('pageerror', (e) => add(`error ${e.message}`));
	const look = async (name) => {
		await page.waitForTimeout(80);
		const found = await page.evaluate(inspect);
		await page.screenshot({ path: `${out}/${n}-${view}-${name}.png` });
		const list = await page.evaluate(texts);
		const hide = await page.addStyleTag({
			content:
				'* { -webkit-text-fill-color: transparent !important } svg text { fill: transparent !important } .usedline, button { text-decoration-color: transparent !important }'
		});
		const png = (await page.screenshot()).toString('base64');
		await hide.evaluate((style) => style.remove());
		found.push(...(await lab.evaluate(contrast, { png, list })));
		found.forEach((x) => add(x, name));
	};
	const open = async (state = 'normal') => {
		await page.goto(new URL(file, here).href + `?state=${state}`, { waitUntil: 'load' });
		await page.waitForTimeout(150);
	};
	let taps = 0;
	const tap = async (selector) => {
		await page.locator(selector).filter({ visible: true }).first().click();
		taps++;
	};
	const reach = async (steps, name) => {
		for (const [i, step] of steps.entries()) {
			await tap(step);
			if (name && i < steps.length - 1) await look(`${name}-${i + 1}`);
		}
	};
	const day = (id) => page.evaluate(`A.week.find((w) => w.id === '${id}')?.day`);
	const counts = {};
	const tasks = {
		first: () => look('first'),
		away: async () => {
			await reach(way.away, 'away');
			await page.locator(way.keep).waitFor();
			await look('away-offer');
			if ((await day('long')) !== 5) throw new Error('changed before the yes');
			await tap(way.keep);
			if ((await day('long')) !== 6 || (await day('run')) !== 4) throw new Error('not changed');
			await look('away-saved');
			const n = taps;
			await tap('[data-undo]');
			if ((await day('long')) !== 5) throw new Error('not undone');
			taps = n;
		},
		fade: async () => {
			if (way.fade) await reach(way.fade);
			else {
				await page.locator('#q').fill('Why did I fade on Saturday?');
				await page.keyboard.press('Enter');
				taps = 'typed';
			}
			await page.getByText(FADE).first().waitFor();
			await page.locator('[data-used]').last().waitFor();
			await look('fade');
			await page.locator('[data-used]').last().click();
			await page.getByText('api.mistral.ai').waitFor();
			await look('sent');
		},
		type: async () => {
			await reach(way.type);
			await page.locator('#q').fill('I only have 40 min <b>today</b>');
			await page.keyboard.press('Enter');
			await page.locator(way.keep).waitFor();
			await look('typed');
		},
		unknown: async () => {
			await reach(way.type);
			await page.locator('#q').fill('Tell me a joke');
			await page.keyboard.press('Enter');
			await page.getByText('This demo doesn’t know that one.').first().waitFor();
			await look('unknown');
		},
		fail: async () => {
			await open('fail');
			await reach(way.away);
			const again = page.getByRole('button', { name: 'Try again' });
			await again.waitFor();
			await look('fail');
			await again.click();
			await page.locator(way.keep).waitFor();
		},
		new: async () => {
			await open('new');
			await look('new');
			await tap(n === 3 ? '#ask' : '[data-fix]');
			await look('connect');
			await tap('[data-connect]');
			await page.locator('.sheet').waitFor({ state: 'detached' });
			await look('connected');
		},
		offline: async () => {
			await open('offline');
			if (n === 3) await tap('#ask');
			await look('offline');
		},
		ride: async () => {
			await open('ride');
			if (n === 3) await tap('#ask');
			await look('ride');
		}
	};
	for (const [name, task] of Object.entries(tasks)) {
		taps = 0;
		await open();
		try {
			await task();
			counts[name] = taps;
		} catch (e) {
			add(`${name} failed: ${e.message.split('\n')[0]}`);
			await page.screenshot({ path: `${out}/${n}-${view}-${name}-FAILED.png` });
		}
	}
	await context.close();
	console.log(
		[
			`${file} ${view}: away ${counts.away} taps, fade ${counts.fade}`,
			...[...issues].map(([text, where]) => `   ${text}  [${where.join(', ')}]`)
		].join('\n')
	);
	return issues.size;
}
// Pages and sizes do not depend on each other, so they are walked side by side.
const browser = await chromium.launch();
const jobs = pages.flatMap((file) => Object.keys(VIEWS).map((view) => [file, view]));
let bad = 0;
await Promise.all(
	Array.from(
		{ length: Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2))) },
		async () => {
			for (let job; (job = jobs.shift());) {
				// Await first: `bad += await …` would lose counts of walks that end meanwhile.
				const found = await walk(browser, ...job);
				bad += found;
			}
		}
	)
);
await browser.close();
console.log(bad ? `${bad} findings` : 'No findings');
process.exit(bad ? 1 : 0);
