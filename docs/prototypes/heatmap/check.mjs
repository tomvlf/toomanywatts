// SPDX-License-Identifier: Apache-2.0
// Walks every heatmap prototype on a phone, a small phone and a desktop through five tasks: open the
// last ride, see how often you were in Zingem, show only 2026, show only runs, and find somewhere you
// have not been lately. Counts the taps, tries what is special about each page, opens the other
// situations, and reports script errors, sideways overflow, small targets, overlapping and
// low-contrast text. Names drawn on the canvas are not checked.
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
		if (el.closest('.toast')) continue;
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own) continue;
		if (
			el.scrollWidth > el.clientWidth + 2 &&
			style.display !== 'inline' &&
			style.overflow !== 'visible'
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
		.filter(([, b]) => b.width && b.top < innerHeight && b.bottom > 0)
		.filter(([el, b]) => {
			const bar =
				!el.closest('.sheet-top, .sky') && document.querySelector('dialog[open] .sheet-top, .sky');
			return !bar || b.top >= bar.getBoundingClientRect().bottom;
		});
	for (const [i, [a, p]] of texts.entries())
		for (const [b, q] of texts.slice(i + 1)) {
			if (a.contains(b) || b.contains(a) || a.closest('.item') !== b.closest('.item')) continue;
			const wide = Math.min(p.right, q.right) - Math.max(p.left, q.left);
			const high = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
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
			const bar =
				el.closest('.sheet') && !el.closest('.sheet-top') && root.querySelector('.sheet-top');
			// Scrolled away under the title of the sheet.
			if (bar && box.top < bar.getBoundingClientRect().bottom) continue;
			if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) continue;
			const top = document.elementFromPoint(x, y);
			// Partly under a bar that stays in place while the page scrolls.
			const ends = [
				document.elementFromPoint(box.x + 2, box.y + 2),
				document.elementFromPoint(box.right - 2, box.bottom - 2)
			];
			if (!el.closest('svg') && ends.some((e) => e && !el.contains(e) && !e.contains(el))) continue;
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
	const context = await browser.newContext({ viewport: VIEWS[view], reducedMotion: 'reduce' });
	const page = await context.newPage();
	const lab = await context.newPage();
	await page.bringToFront();
	page.setDefaultTimeout(5000);
	/** Each problem once, with the screens it was seen on. */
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
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(80);
	};
	let taps = 0;
	const click = async (target) => {
		await target.click();
		taps++;
		await page.waitForTimeout(60);
	};
	const must = async (text) => {
		if (!(await page.evaluate(seen, text))) throw new Error(`"${text}" is not on the screen`);
	};
	const show = async (set, v) => {
		await click(page.locator('[data-filter]'));
		await click(page.locator(`dialog [data-set="${set}"][data-v="${v}"]`));
		await click(page.locator('dialog [data-done]'));
	};
	const tasks = {
		last: async () => {
			const id = await page.evaluate(() => H.last.id);
			const link = page.locator(`main [data-ride="${id}"]`).first();
			if (await link.count()) await click(link);
			else {
				await click(page.locator('[data-search]'));
				await click(page.locator(`dialog [data-ride="${id}"]`).first());
			}
			await must('New roads');
		},
		place: async () => {
			const times = await page.evaluate(() =>
				H.times(H.visits(H.places.find((p) => p.name === 'Zingem')).length)
			);
			await click(page.locator('[data-search]'));
			await page.locator('dialog input').fill('zinge');
			taps++;
			await must(times);
		},
		year: async () => {
			await show('year', 2026);
			await must('2026');
		},
		runs: async () => {
			await show('sport', 'run');
			await must('Runs');
		},
		// Each page answers this in its own way; what counts is a name of a place on the screen.
		idea: async () => {
			const ways = {
				2: () => must('Another'),
				4: () => page.locator('.idea').waitFor(),
				6: async () => {
					await click(page.locator('[data-next]'));
					await must('Near');
				},
				7: () => must('last time'),
				8: () => must('Under the snow'),
				9: () => must('Only in'),
				10: async () => {
					await click(page.locator('[data-order="old"]'));
					await must('2024');
				}
			};
			if (!ways[n]) throw new Error('-');
			await ways[n]();
		}
	};
	const text = (s) => page.locator(s).first().textContent();
	/** What only this page does. */
	const special = {
		1: async () => {
			await page.locator('canvas.map').focus();
			const at = await page.evaluate(() => {
				const b = document.querySelector('.card').getBoundingClientRect();
				return innerWidth < 900
					? [innerWidth / 2, (b.top + 60) / 2]
					: [innerWidth / 2, innerHeight / 2];
			});
			// Tap round the middle until a road is under the finger.
			for (const [x, y] of [
				[0, 0],
				[30, 0],
				[-30, 20],
				[0, 50],
				[40, 60],
				[-50, -40]
			]) {
				await page.mouse.click(at[0] + x, at[1] + y);
				if (await page.locator('[data-list]').count()) break;
			}
			await must('Last time');
			await look('tapped');
			await page.locator('[data-list]').click();
			await must('Been here');
		},
		2: async () => {
			const before = await text('#part');
			await page.locator('#another').click();
			await page.locator('#reach').press('End');
			if ((await text('#part')) === before) throw new Error('same share');
		},
		3: async () => {
			await page.locator('#at').press('Home');
			if (!(await text('#month')).includes('January 2024')) throw new Error('not at the start');
			await page.locator('#play').click();
			await page.waitForTimeout(700);
			await page.locator('#play').click();
			if ((await text('#month')).includes('January 2024')) throw new Error('does not play');
		},
		4: async () => {
			const before = await text('#way');
			await page.locator('.dial canvas').press('ArrowRight');
			await page.locator('.dial canvas').press('ArrowRight');
			if ((await text('#way')) === before) throw new Error('did not turn');
		},
		5: async () => {
			for (let i = 0; i < 4; i++) await page.locator('#least').press('ArrowRight');
			await must('10 times or more');
		},
		6: async () => {
			await page.locator('[data-next]').click();
			await page.locator('[data-next]').click();
		},
		7: async () => {
			await page.locator('.pickers button').first().click();
			await must('Kwaremont loop');
		},
		8: async () => {
			await page.locator('[data-old]').first().click();
			await page.locator('[data-span="3"]').click();
			await must('Last year');
		},
		9: async () => {
			for (let i = 0; i < 25; i++) await page.locator('#cut').press('ArrowRight');
			await page.locator('.then select').selectOption('2024');
			await must('Only in 2024');
		},
		10: async () => {
			await page.locator('[data-order="most"]').click();
			await page.locator('[data-spot]').nth(3).click();
			await page.locator('[data-spot][aria-pressed="true"]').click();
			await must('Been here');
		}
	};
	const counts = {};
	for (const [name, task] of [...Object.entries(tasks), ['special', special[n]]]) {
		await open();
		if (name === 'last') await look('open');
		taps = 0;
		try {
			await task();
			counts[name] = taps;
		} catch (error) {
			counts[name] = error.message === '-' ? '-' : 'X';
			if (error.message !== '-') add(`FAILED ${name}: ${error.message.split('\n')[0]}`);
		}
		await look(name);
	}
	delete counts.special;
	for (const query of ['?state=few', '?state=new']) {
		await open(query);
		await look(query.slice(7));
	}
	await context.close();
	return { file, view, counts, issues };
}

const browser = await chromium.launch();
const jobs = pages.flatMap((file) => Object.keys(VIEWS).map((view) => [file, view]));
const results = [];
await Promise.all(
	Array.from({ length: Number(process.env.WORKERS ?? 5) }, async () => {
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
