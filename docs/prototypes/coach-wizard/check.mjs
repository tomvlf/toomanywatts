// SPDX-License-Identifier: Apache-2.0
// Walks every prototype through one task (a gran fondo on a Sunday about 16 weeks away, usual
// days), counts the taps and reports script errors, sideways overflow, small targets and
// low-contrast text. Usage: node check.mjs <screenshot folder> [page number ...]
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
const target = new Date();
target.setHours(12, 0, 0, 0);
target.setDate(target.getDate() + 112 + ((7 - target.getDay()) % 7));
const iso = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
const spoken = target.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

const inspect = () => {
	const found = [];
	const lum = (rgb) => {
		const [r, g, b] = rgb.map((v) =>
			(v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
		);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	// color-mix() computes to color(srgb 0..1), everything else to rgb(0..255).
	const nums = (c) => {
		const n = c.match(/[\d.]+/g).map(Number);
		return c.startsWith('color(') ? n.map((v, i) => (i < 3 ? v * 255 : v)) : n;
	};
	const root = document.querySelector('dialog[open]') ?? document.body;
	if (document.documentElement.scrollWidth > innerWidth + 1)
		found.push(`overflow ${document.documentElement.scrollWidth}`);
	for (const el of root.querySelectorAll('*')) {
		const box = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (!box.width || style.visibility === 'hidden' || el.closest('.sr')) continue;
		if (el.matches('button, a, input') && !el.disabled && (box.height < 43.5 || box.width < 31))
			found.push(
				`small ${Math.round(box.width)}x${Math.round(box.height)} "${(el.ariaLabel || el.textContent).trim().slice(0, 24)}"`
			);
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (!own || el.closest(':disabled') || el.closest('[data-art]')) continue;
		if (
			el.scrollWidth > el.clientWidth + 2 &&
			style.display !== 'inline' &&
			style.overflow !== 'visible'
		)
			found.push(`clipped "${el.textContent.trim().slice(0, 24)}"`);
		if (parseFloat(style.fontSize) < 12.9)
			found.push(`tiny ${style.fontSize} "${el.textContent.trim().slice(0, 24)}"`);
		// Flat backgrounds only: text over drawn art is judged from the screenshots.
		let at = el,
			bg = null;
		while (at && !bg) {
			const s = getComputedStyle(at),
				c = nums(s.backgroundColor);
			if (s.backgroundImage !== 'none' || at.querySelector(':scope > svg[preserveAspectRatio]'))
				break;
			if (c.length < 4 || c[3] === 1) bg = c.slice(0, 3);
			at = at.parentElement;
		}
		if (!bg) continue;
		const [a, b] = [lum(nums(style.color).slice(0, 3)), lum(bg)].sort((x, y) => y - x);
		const ratio = (a + 0.05) / (b + 0.05);
		const size = parseFloat(style.fontSize),
			big = size >= 24 || (size >= 18.66 && style.fontWeight >= 700);
		if (ratio < (big ? 3 : 4.5))
			found.push(`contrast ${ratio.toFixed(1)} "${el.textContent.trim().slice(0, 24)}"`);
	}
	return [...new Set(found)];
};

async function walk(browser, file, view) {
	const n = parseInt(file);
	const context = await browser.newContext({
		viewport: view === 'm' ? { width: 390, height: 844 } : { width: 1360, height: 850 },
		reducedMotion: 'reduce'
	});
	const page = await context.newPage();
	page.setDefaultTimeout(4000);
	const issues = new Set();
	page.on('pageerror', (e) => issues.add(`error ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && issues.add(`console ${m.text()}`));
	let taps = 0,
		typed = 0,
		shot = 0;
	const snap = async () => {
		(await page.evaluate(inspect)).forEach((x) => issues.add(x));
		await page.screenshot({ path: `${out}/${n}-${view}-${++shot}.png` });
	};
	const tap = async (selector) => {
		const el = page.locator(selector).filter({ visible: true }).first();
		await el.click();
		taps++;
		await page.waitForTimeout(220);
	};
	const goal = '[data-goal="gran-fondo"]:visible';
	const date = async () => {
		const day = page.locator(`[data-date="${iso}"]`).filter({ visible: true });
		for (let i = 0; i < 6 && !(await day.count()); i++) await tap('[data-go="1"]');
		await tap(`[data-date="${iso}"]`);
	};
	const primary = '.primary:not(:disabled)';
	const flows = {
		1: async () => {
			await tap(goal);
			await snap();
			await date();
			await tap(primary);
			await snap();
			await tap(primary);
			await snap();
			await tap(primary);
		},
		2: async () => {
			await tap('[data-row="goal"]');
			await snap();
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		3: async () => {
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		4: async () => {
			await tap(primary);
			await snap();
			await tap(goal);
			await date();
			await snap();
			await tap(primary);
		},
		5: async () => {
			await tap('#goal');
			await tap(goal);
			await snap();
			await tap(`[data-date="${iso}"]`);
			await snap();
			await tap(primary);
		},
		6: async () => {
			await tap('[data-blank="goal"]');
			await snap();
			await tap(goal);
			await date();
			await snap();
			await tap(primary);
		},
		7: async () => {
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		8: async () => {
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		9: async () => {
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		11: async () => {
			await tap(goal);
			await snap();
			await date();
			await snap();
			await tap(primary);
		},
		10: async () => {
			await page.locator('#line').click();
			taps++;
			const text = `gran fondo ${spoken}`;
			await page.keyboard.type(text);
			typed = text.length;
			await page.waitForTimeout(100);
			await snap();
			await page.keyboard.press('Enter');
			taps++;
		}
	};
	try {
		await page.goto(new URL(file, here).href, { waitUntil: 'load' });
		await page.evaluate(() => document.fonts.ready);
		await snap();
		await flows[n]();
		await page.locator('.finish[open]').waitFor();
		await snap();
	} catch (e) {
		issues.add(`FAILED ${e.message.split('\n').slice(0, 3).join(' | ')}`);
		await page.screenshot({ path: `${out}/${n}-${view}-fail.png` }).catch(() => {});
	}
	await context.close();
	return `${file} ${view}: ${taps} taps${typed ? ` + ${typed} characters` : ''}${issues.size ? `\n   ${[...issues].join('\n   ')}` : ', clean'}`;
}
const browser = await chromium.launch();
const jobs = pages.flatMap((f) => [
	[f, 'm'],
	[f, 'd']
]);
const results = [];
await Promise.all(
	Array.from({ length: 6 }, async () => {
		for (let job; (job = jobs.shift());) results.push(await walk(browser, ...job));
	})
);
await browser.close();
console.log(results.sort((a, b) => parseInt(a) - parseInt(b)).join('\n'));
