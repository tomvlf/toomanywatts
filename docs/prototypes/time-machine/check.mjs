// SPDX-License-Identifier: Apache-2.0
// Opens every Time machine prototype on three screens, for a ride, a run, a new athlete and in the
// dark, walks through what can be compared and moves the other day. Reports script errors,
// sideways overflow, small targets and small text, and saves a picture of each step.
// Usage: node check.mjs <screenshot folder>
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: node check.mjs <screenshot folder>');
mkdirSync(out, { recursive: true });
const here = new URL('.', import.meta.url);
const pages = readdirSync(fileURLToPath(here)).filter((f) => /^\d-.*\.html$/.test(f));
const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1392, 850]
];
const STATES = ['', 'sport=run', 'dark', 'state=new'];
const inspect = () => {
	const found = [];
	if (document.documentElement.scrollWidth > innerWidth) found.push('sideways overflow');
	for (const el of document.querySelectorAll('main *')) {
		const box = el.getBoundingClientRect();
		const name = (el.ariaLabel || el.textContent).trim().slice(0, 24);
		if (!box.width || el.closest('.sr, svg')) continue;
		if (el.matches('button, input') && (box.height < 43.5 || box.width < 43.5))
			found.push(`small target "${name}"`);
		const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
		if (own && parseFloat(getComputedStyle(el).fontSize) < 14) found.push(`small text "${name}"`);
	}
	return found;
};
let faults = 0;
let count = 0;
const browser = await chromium.launch();
const walk = async ([file, [screen, width, height], state]) => {
	const id = `${file[0]}-${screen}-${state.replace('=', '-') || 'ride'}`;
	const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
	page.setDefaultTimeout(5000);
	const tell = (fault) => {
		faults++;
		console.log(`${id}: ${fault}`);
	};
	page.on('pageerror', (error) => tell(error.message));
	const step = async (name) => {
		for (const fault of await page.evaluate(inspect)) tell(`${name}: ${fault}`);
		await page.screenshot({ path: join(out, `${id}-${name}.png`) });
		count++;
	};
	try {
		await page.goto(`${new URL(file, here).href}?${state}`);
		await page.evaluate(() => document.fonts.ready);
		await step('1');
		if (state === 'state=new') return;
		const choices = page.locator('[role=tab], .tiles button');
		for (const n of [1, (await choices.count()) - 1]) {
			await choices.nth(n).click();
			await step(n === 1 ? '2' : '3');
		}
		const day = page.getByRole('slider', { name: 'Compare with' });
		const before = await day.getAttribute('aria-valuetext');
		await day.press('End');
		if ((await day.getAttribute('aria-valuetext')) === before) tell('the day did not move');
		await page.getByRole('button', { name: 'Best' }).click();
		await choices.first().click();
		await step('4');
	} catch (error) {
		tell(error.message.split('\n')[0]);
	} finally {
		await page.close();
	}
};
const jobs = pages.flatMap((file) =>
	SCREENS.flatMap((s) => STATES.map((state) => [file, s, state]))
);
/** Four at a time, so a small computer keeps up. */
await Promise.all(
	Array.from({ length: 4 }, async () => {
		while (jobs.length) await walk(jobs.shift());
	})
);
await browser.close();
console.log(`${count} pictures, ${faults} faults`);
process.exitCode = faults ? 1 : 0;
