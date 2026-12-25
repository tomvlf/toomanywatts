// SPDX-License-Identifier: Apache-2.0
// Walks every menu to every page on a phone and compares the taps with the table, then looks
// for script errors, small targets and sideways overflow. Usage: node check.mjs <screenshot folder>
import { chromium } from '@playwright/test';

const out = process.argv[2];
if (!out) throw new Error('Usage: node check.mjs <screenshot folder>');
const url = new URL('index.html', import.meta.url).href;
const browser = await chromium.launch();
const problems = [];
const ids = ['today', 'switch-on-top', 'row-above-the-bar', 'big-train', 'library-stays'];
await Promise.all(
	ids.map(async (id) => {
		const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } });
		page.on('pageerror', (error) => problems.push(`${id}: ${error.message}`));
		page.on(
			'requestfailed',
			(r) => r.url().startsWith('file') && problems.push(`${id}: ${r.url()}`)
		);
		await page.goto(`${url}#${id}`);
		const pages = await page.evaluate(() => Object.keys(globalThis.NAV.PAGES));
		for (const target of pages) {
			// Breadth first through what the menu itself offers, from a tab the page is not in.
			const found = await page.evaluate(
				async ({ id, target }) => {
					const { MENUS, taps, tabOf } = globalThis.NAV;
					const menu = MENUS.find((m) => m.id === id);
					const app = document.getElementById('app');
					const start = () => {
						document.querySelector(`[data-menu="${id}"]`).click();
						const first = tabOf(menu, target) === 0 ? 'coach' : 'home';
						app.querySelector(`.bar [data-go="${first}"]`).click();
					};
					const doors = () => [
						...app.querySelectorAll('.bar button, .strip button, .sheet button')
					];
					const at = () => app.querySelector('.view').dataset.page;
					let paths = [[]];
					for (let depth = 1; depth <= 4; depth++) {
						const next = [];
						for (const path of paths) {
							start();
							path.forEach((i) => doors()[i].click());
							const count = doors().length;
							for (let i = 0; i < count; i++) {
								start();
								path.forEach((step) => doors()[step].click());
								doors()[i].click();
								if (at() === target) return [depth, taps(menu, target)];
								if (depth < 3) next.push([...path, i]);
							}
						}
						paths = next;
					}
					return [null, taps(menu, target)];
				},
				{ id, target }
			);
			// Chat hides inside a Settings panel today, which the photo cannot open.
			if (found[0] !== found[1] && !(id === 'today' && target === 'chat'))
				problems.push(`${id}: ${target} takes ${found[0]}, the table says ${found[1]}`);
		}
		for (const size of ['phone', 'side', 'desk']) {
			await page.click(`[data-size="${size}"]`);
			await page.evaluate((id) => document.querySelector(`[data-menu="${id}"]`).click(), id);
			await page.evaluate(() => document.querySelector('.bar [data-go="activities"]').click());
			const small = await page.evaluate(() =>
				[...document.querySelectorAll('.bar button, .strip button')]
					.filter(
						(b) => b.offsetHeight < 44 || b.offsetWidth < 44 || b.scrollWidth > b.clientWidth + 1
					)
					.map((b) => b.textContent || b.ariaLabel)
			);
			if (small.length) problems.push(`${id} ${size}: small or clipped ${small}`);
			await page.waitForTimeout(250);
			await page.locator('#app').screenshot({ path: `${out}/${size}-${id}.png` });
		}
		if (id === 'switch-on-top')
			for (const width of [390, 360, 720]) {
				await page.setViewportSize({ width, height: 844 });
				await page.click('[data-size="phone"]');
				await page.waitForTimeout(150);
				const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
				if (wide > 0) problems.push(`page is ${wide} px too wide at ${width}`);
				await page.screenshot({ path: `${out}/page-${width}.png`, fullPage: true });
			}
		else if (id === 'big-train')
			await page.screenshot({ path: `${out}/page-wide.png`, fullPage: true });
	})
);
await browser.close();
console.log(problems.length ? problems.join('\n') : 'No problems');
process.exitCode = problems.length ? 1 : 0;
