// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks the Routes prototype in a real browser: every size, light and dark, with 0, 1 and 12 routes.
 * Run: node docs/prototypes/routes/check.mjs [folder for pictures]
 */
import { chromium } from '@playwright/test';

const page = new URL('index.html', import.meta.url).href;
const out = process.argv[2];
const problems = [];
const browser = await chromium.launch();
for (const [w, h] of [
	[390, 844],
	[360, 640],
	[1392, 850]
])
	for (const dark of ['', '&dark'])
		await Promise.all(
			['n=0', 'n=1', 'n=12', 'n=12&screen=wall', 'n=12&screen=goal', 'n=12&screen=goal&noftp'].map(
				async (query) => {
					const tab = await browser.newPage({ viewport: { width: w, height: h } });
					const where = `${w}x${h} ${query}${dark}`;
					tab.on('pageerror', (error) => problems.push(`${where}: ${error.message}`));
					await tab.goto(`${page}?${query}${dark}`);
					await tab.waitForTimeout(150);
					const seen = await tab.evaluate(() => {
						const box = (q) => document.querySelector(q)?.getBoundingClientRect();
						const go = box('.panel .go');
						const nav = box('nav');
						const wide = innerWidth >= 900;
						return {
							sideways: document.documentElement.scrollWidth > innerWidth,
							button: !go || go.bottom <= (wide ? innerHeight : nav.top),
							small: [...document.querySelectorAll('main button')].filter(
								(b) => b.offsetHeight && b.offsetHeight < 44
							).length,
							words: (box('.words')?.bottom ?? 0) <= (box('.cut')?.top ?? Infinity)
						};
					});
					if (seen.sideways) problems.push(`${where}: scrolls sideways`);
					if (!seen.button) problems.push(`${where}: the main button is off the first screen`);
					if (seen.small) problems.push(`${where}: ${seen.small} buttons under 44 px`);
					if (!seen.words) problems.push(`${where}: the words run into the handles`);
					if (out) await tab.screenshot({ path: `${out}/${where.replace(/\W+/g, '-')}.png` });
					await tab.close();
				}
			)
		);
// A part with the arrow keys, add, rename and remove.
const tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
tab.on('pageerror', (error) => problems.push(`steps: ${error.message}`));
await tab.goto(`${page}?n=1`);
const expect = async (what, ok) => (await ok) || problems.push(`steps: ${what}`);
await tab.locator('#from').focus();
for (let i = 0; i < 20; i++) await tab.keyboard.press('ArrowRight');
await expect('the part shows', tab.getByText('2 to 42 km').isVisible());
await tab.locator('.words .pill').click();
await expect('the whole route is back', tab.locator('.words .pill').isHidden());
await tab.getByRole('button', { name: 'Add GPX' }).click();
await expect(
	'the new route is chosen',
	tab.getByRole('heading', { name: 'Three valleys' }).isVisible()
);
await tab.getByRole('button', { name: 'Make it my goal' }).click();
console.log('120 km, 1,500 m up:', await tab.locator('.words p').innerText());
await tab.goto(`${page}?n=1`);
await tab.getByRole('button', { name: /^More/ }).click();
await tab.getByRole('button', { name: 'Remove' }).click();
await tab.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
await expect('no routes are left', tab.getByRole('heading', { name: 'No routes' }).isVisible());
await browser.close();
console.log(problems.length ? problems.join('\n') : 'No problems');
process.exitCode = problems.length ? 1 : 0;
