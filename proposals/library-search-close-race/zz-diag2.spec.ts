// SPDX-License-Identifier: Apache-2.0
// DIAGNOSTIC ONLY (temporary): exact copy of the workouts library-search flow with event
// hooks; dumps the logged timeline and page state only when a step fails.
import { expect, test } from '@playwright/test';

test('diag2: exact search flow with timeline', async ({ page }) => {
	await page.addInitScript(() => {
		window.__log = [];
		const stamp = (op, extra = {}) =>
			window.__log.push({
				op,
				t: Math.round(performance.now()),
				active:
					document.activeElement === document.body
						? 'BODY'
						: (document.activeElement?.getAttribute?.('aria-label') ??
							document.activeElement?.tagName),
				...extra
			});
		const showModal = HTMLDialogElement.prototype.showModal;
		HTMLDialogElement.prototype.showModal = function () {
			stamp('showModal:before', { open: this.open, connected: this.isConnected });
			const r = showModal.call(this);
			stamp('showModal:after', { open: this.open });
			return r;
		};
		const close = HTMLDialogElement.prototype.close;
		HTMLDialogElement.prototype.close = function () {
			stamp('close:before', { open: this.open, connected: this.isConnected });
			const r = close.call(this);
			stamp('close:after', { open: this.open });
			return r;
		};
		document.addEventListener(
			'focusin',
			(e) => stamp('focusin', { target: e.target?.getAttribute?.('aria-label') ?? e.target?.tagName }),
			true
		);
		document.addEventListener(
			'keydown',
			(e) => stamp('keydown', { key: e.key, target: e.target?.getAttribute?.('aria-label') ?? e.target?.tagName }),
			true
		);
		for (const type of ['cancel', 'close']) {
			document.addEventListener(
				type,
				(e) =>
					stamp(type, {
						target: e.target?.tagName,
						open: e.target?.open,
						connected: e.target?.isConnected,
						defaultPrevented: e.defaultPrevented
					}),
				true
			);
		}
	});

	const state = () =>
		page.evaluate(() => {
			const dialogs = [...document.querySelectorAll('dialog')].map((d) => ({
				label: d.getAttribute('aria-labelledby'),
				open: d.open,
				modal: d.matches(':modal'),
				connected: d.isConnected,
				children: d.children.length,
				display: getComputedStyle(d).display
			}));
			return {
				active:
					document.activeElement === document.body
						? 'BODY'
						: (document.activeElement?.getAttribute?.('aria-label') ??
							document.activeElement?.tagName),
				dialogs
			};
		});

	try {
		await page.setViewportSize({ width: 360, height: 740 });
		await page.goto('/library');
		const opener = page.getByRole('button', { name: 'Search' });
		await opener.click();
		const search = page.getByRole('dialog', { name: 'Search' });
		const field = search.getByRole('searchbox');
		const rows = search.getByRole('listitem');
		const matches = async () =>
			parseInt((await search.getByRole('status').innerText()).replace(/\D/g, ''), 10);

		await field.fill('hard');
		await expect(rows).toHaveCount(24);
		await expect(rows.filter({ hasText: /Threshold|VO2 max/ })).toHaveCount(24);
		const hard = await matches();
		await field.fill('hard load 60');
		await expect(search.getByRole('button', { name: 'Remove Load 60' })).toBeVisible();
		const both = await matches();
		expect(both).toBeGreaterThan(0);
		expect(both).toBeLessThan(hard);
		expect(await search.evaluate((el) => [el.clientWidth, el.scrollWidth])).toEqual([360, 360]);

		await search.getByRole('button', { name: 'Remove Load 60' }).press('Enter');
		await expect.poll(matches).toBe(hard);
		await search.getByRole('button', { name: 'Close' }).press('Enter');
		await expect(search).toBeHidden();
		await expect(opener).toBeFocused();
		console.log('after Close button:', JSON.stringify(await state()));
		await opener.press('Enter');
		console.log('after 2nd open:', JSON.stringify(await state()));
		await page.keyboard.press('Escape');
		console.log('after Escape:', JSON.stringify(await state()));
		await expect(search).toBeHidden();
		await expect(opener).toBeFocused();

		await opener.press('Enter');
		await field.fill('load 60');
		await field.press('Enter');
		await expect(page).toHaveURL(/\/workout\/library/);
		const load = page.getByRole('region', { name: 'Training load' });
		await expect(load).toContainText(/TSS at threshold\s*(5[5-9]|6[0-5])\b/);
	} catch (error) {
		console.log('FAILED:', error.message.split('\n')[0]);
		console.log('state at failure:', JSON.stringify(await state()));
		const log = await page.evaluate(() => window.__log.splice(0));
		for (const entry of log.slice(-50)) console.log('   ', JSON.stringify(entry));
		throw error;
	}
});
