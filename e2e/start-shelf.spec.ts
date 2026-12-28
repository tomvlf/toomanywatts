// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Open a library workout the way a rider does. */
async function openWorkout(page: Page, id: string) {
	await page.goto(`/workout/${id}`);
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
}

test('an opened run starts on the running shelf, although an FTP is known', async ({ page }) => {
	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^FTP/ }).click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	await ftp.getByRole('textbox', { name: 'FTP' }).fill('250');
	await ftp.getByLabel('From', { exact: true }).fill('2026-01-05');
	await ftp.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(ftp.getByText('Saved · 5 Jan 2026')).toBeVisible();

	await openWorkout(page, 'library:run-cruise-3x8min');
	await expect(page.getByRole('radio', { name: 'Run' })).toBeChecked();
	await expect(page.getByRole('button', { name: /^Start / }).first()).toHaveAccessibleName(
		'Start 3 × 8 min'
	);
	await page.getByRole('button', { name: 'Start 3 × 8 min' }).click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('the rider can leave the sport of the opened workout', async ({ page }) => {
	await openWorkout(page, 'library:run-cruise-3x8min');
	await expect(page.getByRole('button', { name: 'Start 3 × 8 min' })).toBeVisible();
	await page.getByRole('radio', { name: 'Ride' }).click();
	await expect(page.getByRole('button', { name: 'Start free ride' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start 3 × 8 min' })).toHaveCount(0);
});

for (const [width, height] of [
	[390, 844],
	[360, 640],
	[844, 390],
	[1392, 850]
]) {
	test(`the shelf fits ${width} x ${height}, with the discs in one line`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await openWorkout(page, 'library:anaerobic_10x1min-1min_100pct_39min');
		const plays = page.getByRole('button', { name: /^Start / });
		await expect(plays).toHaveCount(3);
		// The long name takes two lines; its disc stays as high as its neighbours.
		const tops = await plays.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
		expect(new Set(tops.map(Math.round)).size).toBe(1);
		// The play button carries the prototype's CSS scale, and Chromium's IntersectionObserver
		// reports a hair under 1 for fractionally transformed elements (float precision), while the
		// button is fully in view; 0.999 still catches any button actually pushed out of view.
		await expect(plays.first()).toBeInViewport({ ratio: 0.999 });
		await expect(page.getByRole('button', { name: 'No sensors' })).toBeInViewport();
	});
}
