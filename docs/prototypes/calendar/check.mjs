// SPDX-License-Identifier: Apache-2.0
// Walks every calendar prototype on a phone, a small phone and a desktop: today, this week,
// Saturday, the goal, a day in November, moving Saturday's ride to Friday by tapping, undoing it,
// and moving it again by dragging. Counts the taps, opens the other situations, and reports
// script errors, sideways overflow, small targets, clipped, tiny and low-contrast text.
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
			if (el.closest('[aria-hidden="true"]:not(.hand)') && !el.closest('svg')) continue;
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
/** Is this text on the screen now, without scrolling, and not covered? */
const seen = (text) => {
	const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
	const bar = document.querySelector('.app-nav').getBoundingClientRect();
	const foot = bar.width > innerWidth / 2 ? bar.top : innerHeight;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const el = walker.currentNode.parentElement;
		if (el.closest('script, style, .sr') || !walker.currentNode.textContent.includes(text))
			continue;
		if (!el.checkVisibility({ visibilityProperty: true })) continue;
		const box = el.getBoundingClientRect();
		if (
			box.width &&
			box.top >= 0 &&
			box.bottom <= foot + 1 &&
			box.left >= -1 &&
			box.right <= innerWidth + 1
		)
			return true;
	}
	return false;
};

async function walk(browser, file, view) {
	const n = parseInt(file);
	const touch = view !== 'desktop';
	const context = await browser.newContext({
		viewport: VIEWS[view],
		reducedMotion: 'reduce',
		hasTouch: touch
	});
	const page = await context.newPage();
	const lab = await context.newPage();
	await page.bringToFront();
	page.setDefaultTimeout(4000);
	const issues = new Map();
	const add = (text, where = '') => issues.set(text, [...(issues.get(text) ?? []), where]);
	page.on('pageerror', (e) => add(`error ${e.message}`));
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
		found.forEach((x) => add(x, name));
	};
	const open = async (query = '') => {
		await page.goto(new URL(file, here).href + query, { waitUntil: 'load' });
		await page.waitForTimeout(150);
	};
	let taps = 0;
	/** The middle of the part of an element you can really press; cards may cover each other. */
	const spot = async (selector) => {
		const sheet = await page.locator('.sheet[open]').count();
		const target = page
			.locator(sheet ? `.sheet ${selector}` : selector)
			.filter({ visible: true })
			.first();
		await target.scrollIntoViewIfNeeded();
		return target.evaluate((el) => {
			const box = el.getBoundingClientRect();
			const free = [];
			for (let x = 0.02; x < 1; x += 0.04)
				for (let y = 0.02; y < 1; y += 0.04) {
					const p = [box.x + x * box.width, box.y + y * box.height];
					if (el.contains(document.elementFromPoint(...p))) free.push(p);
				}
			if (!free.length) throw new Error('covered');
			const mid = [0, 1].map((k) => free.reduce((s, p) => s + p[k], 0) / free.length);
			const far = (p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]);
			return free.sort((p, q) => far(p) - far(q))[0];
		});
	};
	const tap = async (selector) => {
		await page.mouse.click(...(await spot(selector)));
		taps++;
		await page.waitForTimeout(80);
	};
	const has = (text) => page.evaluate(seen, text);
	const must = async (...words) => {
		for (const text of words)
			if (!(await has(text))) throw new Error(`"${text}" is not on the screen`);
	};
	/** Long weeks is one picture you press: press the row of a week. */
	const press = async (row) => {
		const box = await page.locator('.chart').boundingBox();
		await page.mouse.click(box.x + 60, box.y + ((row + 0.5) / 17) * (box.height - 8));
		taps++;
		await page.waitForTimeout(80);
	};
	/** Which day holds a workout now. */
	const where = (kind) =>
		page.evaluate(
			`C.items.find((i) => i.kind === '${kind}' && i.date >= '2026-12-24' && i.date < '2026-12-28')?.date`
		);
	const saturday = async () => {
		if (n === 6) for (let i = 0; i < 2; i++) await tap('[data-step="1"]');
		else {
			if (n === 9) await tap('[data-month="2026-12"]');
			await tap('[data-day="2026-12-26"]');
		}
	};
	const tasks = {
		today: () => must('Hard ride', 'Start', n === 10 ? '1:15' : '1 h 15'),
		week: () => must(n === 3 ? '1:02 of 5:45' : '1 h 02 of 5 h 45'),
		saturday: async () => {
			if ((await has('Long ride')) && (await has('2 h 30'))) return;
			await saturday();
			await must('Long ride', n === 10 ? '2:30' : '2 h 30');
		},
		goal: async () => {
			if (n === 5) await press(16);
			else if (n === 9) {
				await tap('[data-month="2027-03"]');
				await tap('[data-day="2027-03-07"]');
			} else if (n === 2) {
				await tap('[data-jump="2027-03"]');
			} else await tap('[data-goal]');
			if (n === 3)
				return void ((await page.locator('.flag.mag:visible').count()) || add('no goal'));
			await must('Gran fondo');
		},
		november: async () => {
			const day = '[data-day="2026-11-14"]';
			if (n === 5) await press(0);
			else if (n === 6) {
				await page.locator('.stage').focus();
				for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp');
				for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
				taps = '~2 turns';
			} else if (n === 9) await tap('[data-month="2026-11"]');
			else if (n === 2) await tap('[data-jump="2026-11"]');
			else
				for (let i = 0; i < 8 && !(await page.locator(day).filter({ visible: true }).count()); i++)
					await tap('[data-step="-1"]');
			if (n === 4 && !(await has('1 h 33'))) await tap('[data-step="-1"]');
			if (!(await has('1 h 33'))) await tap(day);
			await must('Long ride', n === 10 ? '1:33' : '1 h 33');
		},
		move: async () => {
			await saturday();
			await tap(n === 10 ? '[data-swap]' : '[data-move]');
			await look('move-to');
			await tap(n === 10 ? '[data-day="2026-12-25"]' : '[data-to="2026-12-25"]');
			if ((await where('long')) !== '2026-12-25') throw new Error('not moved');
			await look('moved');
			await page.locator('[data-undo]').click();
			if ((await where('long')) !== '2026-12-26') throw new Error('not undone');
		},
		drag: async () => {
			if (n === 6) {
				taps = '-';
				return;
			}
			if (n === 9) await tap('[data-month="2026-12"]');
			const id = await page.evaluate(`C.on('2026-12-26')[0].id`);
			const from = await spot(`[data-drag="${id}"]`);
			const to = await spot('[data-day="2026-12-25"]');
			if (touch) {
				const cdp = await context.newCDPSession(page);
				const send = (type, at) =>
					cdp.send('Input.dispatchTouchEvent', {
						type,
						touchPoints: at ? [{ x: at[0], y: at[1] }] : []
					});
				await send('touchStart', from);
				await page.waitForTimeout(400);
				for (let i = 1; i <= 8; i++)
					await send(
						'touchMove',
						from.map((v, k) => v + ((to[k] - v) * i) / 8)
					);
				await page.screenshot({ path: `${out}/${n}-${view}-dragging.png` });
				await send('touchEnd');
			} else {
				await page.mouse.move(...from);
				await page.mouse.down();
				await page.mouse.move(...to, { steps: 8 });
				await page.mouse.up();
			}
			await page.waitForTimeout(120);
			taps = n === 9 ? 2 : 1;
			if ((await where('long')) !== '2026-12-25') throw new Error('not dragged');
			if (await page.locator('.ghost, .lifted, .over').count()) throw new Error('drag left traces');
			if (await page.locator('.sheet[open]').count()) throw new Error('drag opened the day');
		}
	};
	const counts = {};
	for (const [name, task] of Object.entries(tasks)) {
		await open();
		if (name === 'today') await look('open');
		taps = 0;
		try {
			await task();
			counts[name] = taps;
		} catch (error) {
			counts[name] = 'X';
			add(`FAILED ${name}: ${error.message.split('\n')[0]}`);
		}
		if (!['today', 'week'].includes(name)) await look(name);
	}
	for (const state of ['done', 'rest', 'noplan', 'new']) {
		await open(`?state=${state}`);
		await look(state);
	}
	await context.close();
	return { file, view, counts, issues };
}

const browser = await chromium.launch();
const jobs = pages.flatMap((file) => Object.keys(VIEWS).map((view) => [file, view]));
const results = [];
await Promise.all(
	Array.from({ length: Number(process.env.WORKERS ?? 6) }, async () => {
		while (jobs.length) results.push(await walk(browser, ...jobs.shift()));
	})
);
await browser.close();
results.sort((a, b) => parseInt(a.file) - parseInt(b.file) || a.view.localeCompare(b.view));
let bad = 0;
for (const { file, view, counts, issues } of results) {
	console.log(
		`${file} ${view}: ${Object.entries(counts)
			.map(([k, v]) => `${k} ${v}`)
			.join(', ')}`
	);
	for (const [what, where] of issues) {
		bad++;
		console.log(`  - ${what}  [${[...new Set(where)].join(' ')}]`);
	}
}
console.log(bad ? `${bad} problems` : 'No problems');
process.exitCode = bad ? 1 : 0;
