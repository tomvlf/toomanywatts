// SPDX-License-Identifier: Apache-2.0
// DIAGNOSTIC ONLY (temporary): the library search flow with the dev service worker
// fulfilled successfully, to test whether the failed-SW banner interferes.
import { expect, test } from '@playwright/test';

test('diag: library search with working dev-sw', async ({ page, context }) => {
	await context.route('**/dev-sw.js*', (route) =>
		route.fulfill({
			status: 200,
			contentType: 'application/javascript',
			body: 'self.addEventListener("install", () => self.skipWaiting());'
		})
	);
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
	await opener.press('Enter');
	await page.keyboard.press('Escape');
	await expect(search).toBeHidden();
	await expect(opener).toBeFocused();

	await opener.press('Enter');
	await field.fill('load 60');
	await field.press('Enter');
	await expect(page).toHaveURL(/\/workout\/library/);
	const load = page.getByRole('region', { name: 'Training load' });
	await expect(load).toContainText(/TSS at threshold\s*(5[5-9]|6[0-5])\b/);
});
