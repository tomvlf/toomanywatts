// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
test('browse and reopen a saved workout on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/');
	await page.getByRole('link', { name: 'Browse workouts' }).click();
	await page.getByRole('link', { name: /Tempo repeats/ }).click();
	await expect(page.getByText('Run / 35 min')).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Tempo repeats' })).toBeVisible();
	await expect(page.getByRole('listitem')).toHaveCount(5);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('create a run on mobile, correct the pace and reopen both targets', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	await page.getByRole('link', { name: 'Create workout' }).click();
	await page.getByLabel('Workout name').fill('Lakeside loops');
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Minutes').fill('10');
	await page.getByLabel('Fastest').fill('6:15');
	await page.getByLabel('Slowest').fill('5:00');
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.locator('form').getByRole('alert')).toContainText('fastest first');
	await page.getByLabel('Fastest').fill('4:30');
	await page.getByRole('button', { name: 'Add step' }).click();
	const second = page.getByRole('group', { name: 'Step 2' });
	await second.getByLabel('Minutes').fill('3');
	await second.getByLabel('Target').selectOption('hr');
	await second.getByLabel('Minimum').fill('115');
	await second.getByLabel('Maximum').fill('130');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.getByRole('heading', { name: 'Lakeside loops' })).toBeVisible();
	await page.goto('/library');
	const run = page.getByRole('link', { name: /Lakeside loops/ });
	await expect(run).toContainText('4:30–5:00 min/km');
	await run.click();
	await expect(page.getByRole('heading', { name: 'Lakeside loops' })).toBeVisible();
	await page.reload();
	await expect(page.getByText('Run / 13 min')).toBeVisible();
	await expect(page.getByRole('listitem')).toHaveText([
		'10 min at 4:30–5:00 min/km',
		'3 min at 115–130 bpm'
	]);
});

test('library lists calibrated workouts with difficulty and training stress', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	const catalog = page.getByRole('region', { name: 'Calibrated workouts' });
	await expect(catalog.getByText(/workouts match/)).toBeVisible();
	await catalog.getByLabel('Difficulty').selectOption('hard');
	await catalog.getByLabel('Longest').selectOption('60');
	const first = catalog.getByRole('listitem').first().getByRole('link');
	await expect(first).toContainText('Hard');
	await expect(first).toContainText(/\d+\s*TSS/);
	await catalog.getByLabel('Sport').selectOption('run');
	await catalog.getByLabel('Difficulty').selectOption('easy');
	await expect(catalog.getByRole('listitem').first()).toContainText('Easy');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
