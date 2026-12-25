// SPDX-License-Identifier: Apache-2.0
// Walks every library prototype through five tasks on a phone, a small phone and a desktop: an
// hour of sweet spot, an easy half hour, Tuesday's ride again, a run, and planning a workout for
// Saturday. Counts the taps, then opens the other situations and reports script errors, sideways
// overflow, small targets and low-contrast text.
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
		if (
			el.matches('button, a, input:not([type=checkbox])') &&
			!el.disabled &&
			!el.closest('tr') &&
			(box.height < 43.5 || box.width < 31)
		)
			found.push(`small ${Math.round(box.width)}x${Math.round(box.height)} "${name}"`);
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own) continue;
		if (
			!el.closest('[aria-hidden]') &&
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
	page.setDefaultTimeout(15000);
	/** Each problem once, with the screens it was seen on. */
	const issues = {
		map: new Map(),
		add(text) {
			const [, where, what] = /^(\w+): (.*)/s.exec(text) ?? [null, '', text];
			this.map.set(what, [...(this.map.get(what) ?? []), where]);
		}
	};
	page.on('pageerror', (e) => issues.add(`error ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && issues.add(`console ${m.text()}`));
	const look = async (name) => {
		const found = await page.evaluate(inspect);
		await page.screenshot({ path: `${out}/${n}-${view}-${name}.png` });
		const list = await page.evaluate(texts);
		const hide = await page.addStyleTag({
			content: '* { -webkit-text-fill-color: transparent !important }'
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
	const tap = async (selector, has) => {
		const target = page.locator(selector).filter({ visible: true, ...(has && { hasText: has }) });
		await target.first().click();
		taps++;
		await page.waitForTimeout(200);
	};
	/** One drag of a slider counts as one action. */
	const slide = async (selector, value) => {
		await page
			.locator(selector)
			.filter({ visible: true })
			.first()
			.evaluate((el, v) => {
				el.value = v;
				el.dispatchEvent(new Event('input', { bubbles: true }));
			}, value);
		taps++;
		await page.waitForTimeout(200);
	};
	const type = async (text) => {
		await page.locator('#q').fill(text);
		taps++;
		await page.waitForTimeout(200);
	};
	const onMap = async (min, lane) => {
		const spot = await page.evaluate(
			([m, l]) => {
				const box = document.querySelector('#map').getBoundingClientRect();
				const pad = innerWidth < 900 ? [108, 16] : [150, 32];
				const part = (Math.log(m + 25) - Math.log(39)) / (Math.log(265) - Math.log(39));
				return [
					box.x + pad[0] + part * (box.width - pad[0] - pad[1]),
					box.y + ((6 - l + 0.5) * (box.height - 26)) / 7
				];
			},
			[min, lane]
		);
		await page.mouse.click(...spot);
		taps++;
		await page.waitForTimeout(200);
	};
	const sheet = page.locator('dialog.sheet[open]').last();
	/** The open workout: its kind and its minutes. */
	const opened = async (kind, low, high) => {
		await sheet.locator('.facts').waitFor();
		const [said, time] = await sheet.evaluate((box) => [
			box.querySelector('.kind').textContent,
			box.querySelector('.facts dd').textContent
		]);
		const [, h, m] = /(?:(\d+) h)? ?(?:(\d+)(?: min)?)?/.exec(time);
		const min = +(h ?? 0) * 60 + +(m ?? 0);
		if (!kind.test(said) || min < low || min > high) throw new Error(`opened ${said}, ${time}`);
	};
	const wide = view === 'desktop';
	const row = (text) => ['[data-open]', text];
	const tasks = {
		// About an hour (55 to 67 min) of sweet spot, opened.
		hour: async () => {
			await {
				1: () => tap('[data-open]', 'Sweet spot'),
				2: () => tap('.today .name'),
				3: async () => {
					await tap('[data-kind="sweetspot"]');
					await tap('.panel .name');
				},
				4: () => tap('[data-open]:has(small:text-is("3 × 12 min")), section [data-open]', /blocks/),
				5: () => tap('#name'),
				6: () => tap('#list [data-open]'),
				7: () => tap('#list [data-open]', 'Sweet spot'),
				8: async () => {
					await tap('[data-f="sweetspot"]');
					await tap('.line [data-open][aria-label$=", 1 h"]');
				},
				9: async () => {
					await type('1h sweet spot');
					await tap('#out [data-open]');
				},
				10: async () => {
					await slide('[data-range="min"][data-end="0"], #none', 55).catch(() => {});
					if (!wide) {
						taps = 0;
						await tap('#open');
						await slide('dialog [data-range="min"][data-end="0"]', 55);
						await tap('#apply');
						await tap('#list tr');
					} else {
						await tap('#list tr');
						await tap('.preview [data-open]');
					}
				}
			}[n]();
			await opened(n === 4 ? /./ : /Sweet spot/, 53, 67);
		},
		// About half an hour (25 to 35 min), recovery or endurance, opened.
		easy: async () => {
			await {
				1: async () => {
					await slide('#time', 30);
					await tap('.feel [data-feel="easy"]');
					await tap('.hero');
				},
				2: () =>
					tap(
						'section:nth-of-type(2) .cover [data-open], section:nth-of-type(2) [data-open]',
						/Endurance|Recovery/
					),
				3: async () => {
					await tap('[data-kind="recovery"]');
					await tap('.panel .name');
				},
				4: async () => {
					await tap('[data-m="30"]');
					await tap('.kind-tile');
				},
				5: async () => {
					for (const id of ['#easier', '#easier', '#shorter', '#shorter']) await tap(id);
					await tap('#name');
				},
				6: async () => {
					await onMap(30, 1);
					await tap('#list [data-open]');
				},
				7: async () => {
					await tap('[data-i="1"]');
					await slide('#time', 30);
					await tap('[data-open]', /Endurance|Recovery/);
				},
				8: async () => {
					await tap('[data-f="endurance"]');
					const box = await page.locator('#rail').boundingBox();
					await page.mouse.click(box.x + box.width / 2, box.y + (box.height * 1.5) / 8);
					taps++;
					await page.waitForTimeout(250);
					await tap('.line [data-open][aria-label$="30 min"]');
				},
				9: async () => {
					await type('30 min easy');
					await tap('#out [data-open]');
				},
				10: async () => {
					if (!wide) await tap('#open');
					const root = wide ? '#side' : 'dialog';
					await tap(`${root} .tick:has([value="sweetspot"])`);
					await tap(`${root} .tick:has([value="endurance"])`);
					await slide(`${root} [data-range="min"][data-end="0"]`, 25);
					await slide(`${root} [data-range="min"][data-end="1"]`, 35);
					if (!wide) await tap('#apply');
					await tap('#list tr');
					if (wide) await tap('.preview [data-open]');
				}
			}[n]();
			await opened(/Endurance|Recovery/, 24, 36);
		},
		// The ride of last Tuesday.
		again: async () => {
			if (n === 2) await tap('.cover [data-open]', 'Tuesday');
			else if (n === 9) await tap(...row('Tuesday'));
			else {
				await tap('[data-yours]');
				await look('yours');
				await tap('dialog [data-open]', 'Tuesday');
			}
			await opened(/Endurance/, 55, 65);
		},
		// Any run.
		run: async () => {
			await tap('[data-sport="run"]');
			await look('runs');
			if (n === 3) await tap('[data-kind]');
			if (n === 10 && wide) {
				await tap('#list tr');
				await tap('.preview [data-open]');
			} else if (n === 10) await tap('#list tr');
			else await tap('main [data-open]');
			await sheet.locator('.steps', { hasText: '/km' }).waitFor();
		},
		// From an open workout: plan it on Saturday, then close it with Escape.
		plan: async () => {
			await tap('[data-yours]');
			await tap('dialog [data-open]', 'Tuesday');
			await look('workout');
			taps = 0;
			await tap('dialog [data-plan]');
			await tap('dialog [data-day="2"]');
			await page.locator('.toast', { hasText: 'Planned for Saturday' }).waitFor();
			for (let i = 0; i < 3 && (await page.locator('dialog[open]').count()); i++)
				await page.keyboard.press('Escape');
			if (await page.locator('dialog[open]').count()) throw new Error('Escape does not close');
		}
	};
	const counts = [];
	await open();
	await look('open');
	for (const [name, task] of Object.entries(tasks)) {
		taps = 0;
		try {
			await open();
			await task();
			counts.push(`${name} ${taps}`);
		} catch (e) {
			issues.add(`${name}: FAILED ${e.message.split('\n').slice(0, 2).join(' | ')}`);
			await page.screenshot({ path: `${out}/${n}-${view}-${name}-failed.png` });
		}
	}
	for (const query of ['theme=dark', 'state=offline', 'state=new']) {
		await open(`?${query}`);
		await look(query.split('=')[1]);
	}
	await context.close();
	return `${file} ${view}: ${counts.join(', ')}${issues.map.size ? `\n   ${[...issues.map].map(([what, where]) => `${what} (${where.join(', ')})`).join('\n   ')}` : ', clean'}`;
}
const browser = await chromium.launch();
const jobs = pages.flatMap((f) => Object.keys(VIEWS).map((view) => [f, view]));
const results = [];
await Promise.all(
	Array.from({ length: Number(process.env.WORKERS) || 4 }, async () => {
		for (let job; (job = jobs.shift());) results.push(await walk(browser, ...job));
	})
);
await browser.close();
console.log(results.sort((a, b) => parseInt(a) - parseInt(b)).join('\n'));
if (results.some((line) => !line.endsWith('clean'))) process.exitCode = 1;
