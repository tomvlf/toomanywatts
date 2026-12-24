// SPDX-License-Identifier: Apache-2.0
// Walks every climb prototype on a phone, a small phone and a desktop through five tasks: see how
// the last climb went, find your best time on the Koppenberg, see what you could do on the Mur de
// Huy today, find a climb by name and name an unnamed one. Counts the taps, tries what is special
// about each page, opens the other situations, and reports script errors, sideways overflow, small
// targets, overlapping and low-contrast text.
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
	/** Opens a climb: by tapping it when it is on the screen, else through search. */
	const reach = async (id, text) => {
		const mark = await page.evaluate((want) => {
			const bar = document.querySelector('.app-nav').getBoundingClientRect();
			const foot = bar.width > innerWidth / 2 ? bar.top : innerHeight;
			return ['climb', 'dot'].find((kind) =>
				[...document.querySelectorAll(`[data-${kind}="${want}"]`)].some((el) => {
					const b = el.getBoundingClientRect();
					const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
					return y < foot && el.contains(document.elementFromPoint(x, y));
				})
			);
		}, id);
		if (mark) {
			await click(page.locator(`[data-${mark}="${id}"]`).first());
			if (mark === 'dot' && !(await page.locator('dialog[open]').count()))
				await click(page.locator(`[data-dot="${id}"]`));
		} else {
			if (n !== 1) await click(page.locator('[data-search]').first());
			const input = page.locator(n === 1 ? '#search input' : 'dialog[open] input[type=search]');
			await input.fill(text);
			taps++;
			await click(
				page.locator(`${n === 1 ? '#list' : 'dialog[open]'} [data-climb="${id}"]`).first()
			);
		}
	};
	const must = async (text) => {
		if (!(await page.evaluate(seen, text))) {
			// Below the fold: one scroll, counted like a tap.
			await page.evaluate(() => {
				const box =
					[...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#one');
				(box && box.scrollHeight > box.clientHeight ? box : document.scrollingElement).scrollBy(
					0,
					innerHeight * 0.6
				);
			});
			taps++;
			await page.waitForTimeout(60);
		}
		if (!(await page.evaluate(seen, text))) throw new Error(`"${text}" is not on the screen`);
	};
	const value = (id, key) => page.evaluate(([i, k]) => C.clock(C.byId.get(i)[k].s), [id, key]);
	const tasks = {
		last: async () => {
			const time = await value('oude-kwaremont', 'last');
			if (await page.evaluate(seen, time)) return;
			await reach('oude-kwaremont', 'kwaremont');
			await must(time);
		},
		best: async () => {
			const time = await value('koppenberg', 'best');
			if (await page.evaluate(seen, time)) return;
			await reach('koppenberg', 'koppen');
			await must(time);
		},
		today: async () => {
			await reach('ardennes-mur-de-huy', 'huy');
			await must(await value('ardennes-mur-de-huy', 'now'));
		},
		find: async () => {
			const id = await page.evaluate(() => C.climbs.find((c) => c.name === 'Angliru').id);
			await reach(id, 'angl');
			await must('11.0%');
		},
		name: async () => {
			await reach('gulpen-voerendaal-klingeleberg-oost', 'climb 14');
			const input = page.locator('.naming input').filter({ visible: true }).last();
			await input.fill('Klingeleberg');
			taps++;
			await click(page.locator('.naming button').filter({ visible: true }).last());
			await must('Klingeleberg');
		}
	};
	/** What only this page does. */
	const title = () => page.locator('h1').first().textContent();
	const special = {
		1: async () => {
			await page.locator('[data-tab="open"]').click();
			await page.locator('#tools select').selectOption('steep');
			if (!(await page.locator('#list li').first().textContent()).includes('Zoncolan'))
				throw new Error('steepest');
		},
		2: async () => {
			await page.locator('[data-place="italy"]').click();
			if ((await page.locator('.panel li').count()) !== 8)
				throw new Error('Italy is not in the list');
			await page.locator('[data-by="2"]').click();
			await page.locator('canvas').focus();
			await page.keyboard.press('ArrowRight');
		},
		3: async () => {
			const before = await title();
			await page.locator('[data-by="1"]').click();
			if ((await title()) === before) throw new Error('same hill');
			await page.keyboard.press('ArrowRight');
			for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight');
			if (!(await title()).includes('Stelvio')) throw new Error('last hill');
		},
		4: async () => page.locator('[data-all]').click(),
		5: async () => {
			const box = await page.locator('#grab').boundingBox();
			const stage = await page.locator('.stage').boundingBox();
			await page.mouse.move(box.x + 32, box.y + 32);
			await page.mouse.down();
			await page.mouse.move(stage.x + stage.width - 60, stage.y + stage.height * 0.35, {
				steps: 6
			});
			await page.mouse.up();
			if (
				await page.evaluate(
					() => C.climbs.find((c) => c.name === document.querySelector('h1').textContent).m < 9000
				)
			)
				throw new Error('hill did not grow');
		},
		6: async () => {
			await page.locator('.jump button').last().click();
			await page.waitForTimeout(80);
			if ((await page.locator('#band').textContent()) !== 'Hills')
				throw new Error('not down in the hills');
		},
		7: async () => page.locator('[data-by="avg"]').click(),
		8: async () => page.evaluate(() => scrollTo(0, 700)),
		9: async () => {
			await page.locator('.time').press('End');
			await page.locator('#go').click();
			await page.waitForTimeout(400);
			await page.locator('#go').click();
			await page.locator('.time').press('End');
		},
		10: async () => page.evaluate(() => scrollTo(0, 900))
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
			counts[name] = 'X';
			add(`FAILED ${name}: ${error.message.split('\n')[0]}`);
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
