// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { addGpx as add, gpx, HILLY } from './gpx';
import { discardRide, startRide, useSimulator } from './ride';

const title = (page: Page) => page.getByRole('heading', { level: 1 });

test('from a GPX file to riding a part of it', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('button', { name: 'Train' })
		.click();
	await page.getByRole('dialog', { name: 'Train' }).getByRole('link', { name: 'Routes' }).click();
	await expect(page).toHaveURL(/\/routes$/);
	await expect(title(page)).toHaveText('No routes');
	await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);

	await add(page, HILLY);
	await expect(title(page)).toHaveText('Kemmel loop');
	const art = page.getByRole('region', { name: 'Route', exact: true });
	await expect(art).toContainText('20 km');
	await expect(art).toContainText(/(299|300) m up/);

	// The arrow keys move a handle by 100 m; the numbers follow.
	const from = page.getByRole('slider', { name: 'Start of the part' });
	const to = page.getByRole('slider', { name: 'Finish of the part' });
	await from.fill('150');
	await from.press('ArrowRight');
	await expect(from).toHaveAttribute('aria-valuetext', '15.1 km');
	await expect(art).toContainText('4.9 km');
	await expect(art).toContainText(/14[67] m up/);
	// A handle stops 500 m before the other one.
	await to.fill('100');
	await expect(to).toHaveValue('156');
	await to.fill('200');

	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	const name = 'Kemmel loop, 15.1 to 20 km';
	await expect(page.getByRole('button', { name: `Start ${name}` })).toBeVisible();

	// Back returns to the same route and the same part.
	await page.goBack();
	await expect(from).toHaveValue('151');
	const whole = page.getByRole('button', { name: /ride the whole route/ });
	await expect(whole).toHaveText('15.1 to 20 km');
	await whole.click();
	await expect(whole).toHaveCount(0);
	await expect(art).toContainText('20 km');
});

test('rides a part on the simulator, starting at its own slope', async ({ page }) => {
	await page.goto('/routes');
	await add(page, HILLY);
	await page.getByRole('slider', { name: 'Start of the part' }).fill('150');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await useSimulator(page);
	await startRide(page, 'Kemmel loop, 15 to 20 km');
	const ride = page.getByRole('region', { name: 'Live ride' });
	// The whole route starts flat; this part climbs 3% from its first metre.
	await expect(ride.getByRole('heading', { level: 2 })).toContainText('3%');
	await discardRide(page);
});

test('chooses, renames and removes routes, and says when a file has no heights', async ({
	page
}) => {
	await page.goto('/routes');
	await add(page, HILLY);
	await expect(title(page)).toHaveText('Kemmel loop');
	await add(page, gpx('Old railway', 5));
	// The new one is shown at once, without a Start: a road is never assumed to be flat.
	await expect(title(page)).toHaveText('Old railway');
	await expect(title(page)).toBeFocused();
	await expect(page.getByText('This file has no heights.')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Route', exact: true })).toContainText('-- m up');
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);

	const others = page.getByRole('list', { name: 'Other routes' });
	await others.getByRole('button', { name: /Kemmel loop/ }).click();
	await expect(title(page)).toHaveText('Kemmel loop');
	await expect(others.getByRole('button', { name: /Old railway/ })).toBeVisible();

	await page.getByRole('button', { name: 'More for Kemmel loop' }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByRole('textbox', { name: 'Name' }).fill('Sunday loop');
	await sheet.getByRole('button', { name: 'Save name' }).click();
	await expect(title(page)).toHaveText('Sunday loop');

	await page.getByRole('button', { name: 'More for Sunday loop' }).click();
	await sheet.getByRole('button', { name: 'Remove' }).click();
	await expect(page.getByRole('dialog', { name: 'Remove Sunday loop?' })).toBeVisible();
	await sheet.getByRole('button', { name: 'Keep' }).click();
	await sheet.getByRole('button', { name: 'Remove' }).click();
	await sheet.getByRole('button', { name: 'Remove' }).click();
	await expect(title(page)).toHaveText('Old railway');
	await page.reload();
	await expect(title(page)).toHaveText('Old railway');
	await expect(others).toHaveCount(0);
});

for (const [width, height] of [
	[390, 844],
	[360, 640],
	[844, 390],
	[1392, 850]
] as const) {
	test(`everything to start a route is on screen at ${width}x${height}`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.goto('/routes');
		await add(page, HILLY);
		await expect(title(page)).toHaveText('Kemmel loop');
		for (const name of ['Start of the part', 'Finish of the part'])
			await expect(page.getByRole('slider', { name })).toBeInViewport();
		await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeInViewport({
			ratio: 1
		});
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(sideways).toBeLessThanOrEqual(0);
	});
}
