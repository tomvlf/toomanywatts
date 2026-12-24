// SPDX-License-Identifier: Apache-2.0
// Walks every athlete prototype through six tasks on a phone, a small phone and a desktop: read
// today's form, find the easy power zone, use the suggested FTP, see fitness in early June, find
// the easy run pace and type a new FTP. Counts the taps, then opens the other situations and
// reports script errors, sideways overflow, small targets and low-contrast text.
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
		.filter(([, b]) => b.width && b.top < innerHeight && b.bottom > 0);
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
				box: (el.closest('svg, .bib, .fresh b')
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
		await page.waitForTimeout(80);
	};
	let taps = 0;
	const tap = async (selector, has) => {
		const target = page
			.locator(selector)
			.filter({ visible: true, ...(has && { hasText: has }) })
			.first();
		await target.scrollIntoViewIfNeeded();
		await target.click();
		taps++;
		await page.waitForTimeout(60);
	};
	/** One drag of a slider counts as one action; the keyboard stands in for the finger. */
	const drag = async (selector, to) => {
		const at = await page
			.locator(selector)
			.first()
			.evaluate((el, want) => {
				const go = (key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
				go('Home');
				for (let i = 0; i < want; i++) go('ArrowRight');
				return +el.getAttribute('aria-valuenow');
			}, to);
		if (at !== to) throw new Error(`slider at ${at}, not ${to}`);
		taps++;
		await page.waitForTimeout(60);
	};
	const must = async (text) => {
		// Below the fold: one scroll, counted like a tap.
		if (!(await page.evaluate(seen, text))) {
			await page.evaluate(() =>
				(document.querySelector('dialog[open]') ?? document.scrollingElement).scrollBy(
					0,
					innerHeight * 0.6
				)
			);
			taps++;
			await page.waitForTimeout(60);
		}
		if (!(await page.evaluate(seen, text))) throw new Error(`"${text}" is not on the screen`);
	};
	const wide = view === 'desktop';
	/** Opens zones where the page doesn't show them already. */
	const zones = async (text) => {
		if (await page.evaluate(seen, text)) return;
		if (n === 1) await tap('[data-block="power"]');
		else if (n === 7) {
			await tap(`[data-id="${text.includes(':') ? 'pace' : 'ftp'}"]`);
			await tap('[data-open^="zones"]');
		} else if (n !== 5) await tap('[data-zones]');
		await must(text);
	};
	const field = async () => {
		if (n === 1) {
			await tap('[data-block="power"]');
			await tap('.power .edit');
		} else if (n === 7) {
			await tap('[data-id="ftp"]');
			await tap('[data-open="ride"]');
		} else await tap('[data-field="main"]');
	};
	const JUNE = 160;
	const tasks = {
		// Tired or fresh, and how fit, in words and a number (page 6 opens with the 50).
		today: async () => {
			if (n === 10) await tap('[data-load]');
			if (n === 8) await tap('[data-go="1"]');
			await must(n === 10 ? 'training well' : 'Training well');
			if (n !== 6) await must('50');
		},
		easy: () => zones('140–193'),
		use: async () => {
			if (n === 1) await tap('[data-block="power"]');
			if (n === 7) await tap('[data-id="ftp"]');
			if ([1, 3, 5, 8].includes(n)) await tap('[data-use-tip]');
			else if (n === 7) await tap('.do [data-use]');
			else {
				await tap('[data-field="main"]');
				await tap('[data-use]');
			}
			const now = await page.evaluate(() => A.value('main'));
			if (now !== '263') throw new Error(`FTP is ${now}`);
		},
		june: async () => {
			if (n === 2) await drag('.scene', JUNE);
			else if (n === 6) await drag('.track', JUNE);
			else if (n === 1) {
				await tap('[data-block="fit"]');
				await drag('.graph', JUNE);
			} else if (n === 4)
				await drag(
					'.wheel',
					51 - (await page.evaluate((day) => A.weeks.findIndex((w) => day >= w.from), JUNE))
				);
			else if (n === 9) await drag('.shelf', 4);
			else if (n === 7) {
				if (!wide) await tap('[data-id="fitness"]');
				await drag('.plot', 23);
			} else {
				await tap('[data-load]');
				await drag('dialog .plot', JUNE);
			}
			await page.waitForTimeout(30);
			const shown = await page.evaluate(
				() =>
					document.querySelector('main').textContent +
					(document.querySelector('dialog')?.textContent ?? '')
			);
			if (!/5[2-7]/.test(shown)) throw new Error('no early June fitness');
		},
		run: async () => {
			if (n === 7) return zones('5:33–6:17');
			await tap('[data-sport="run"]');
			const text = await page.evaluate(() => A.zones()[1].text);
			await zones(text);
		},
		type: async () => {
			await field();
			await page.locator('#field').fill('270');
			taps++;
			await tap('[data-save]');
			const now = await page.evaluate(() => A.value('main'));
			if (now !== '270') throw new Error(`FTP is ${now}`);
		}
	};
	/** Page 11 is a different page, so it has its own tasks. */
	const compare = {
		numbers: () => must('7'),
		climb: async () => {
			await tap('[data-what="real"]');
			await must('1:49:');
			await tap('[data-n]', 'Huez');
			await must("Alpe d'Huez");
		},
		hold: async () => {
			await tap('[data-what="howLong"]');
			await drag('.scale', 40);
			await must('4 h +');
		},
		month: async () => {
			await tap('[data-what="howLong"]');
			await tap('[data-k]', 'Month ago');
			await must('23 November');
		},
		race: async () => {
			await tap('[data-sport="run"]');
			await tap('[data-what="real"]');
			await tap('[data-n]', /^Marathon/);
			await must('3:39:');
		},
		pace: async () => {
			await tap('[data-sport="run"]');
			await tap('[data-what="howLong"]');
			await tap('[data-k]', 'Best');
		}
	};
	const counts = {};
	for (const [name, task] of Object.entries(n === 11 ? compare : tasks)) {
		await open();
		if (name === 'today' || name === 'numbers') await look('open');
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
	for (const query of ['?state=rested', '?state=new', '?state=new&sport=run', '?sport=run']) {
		await open(query);
		await look(query.replace(/\W+/g, '-').slice(1));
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
