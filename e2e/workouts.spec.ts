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
	await expect(page).toHaveURL(/\/workout\/[^/]+$/);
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
	await catalog.locator('summary').click();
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

test('workout catalog renders block tiles and filters them on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/workouts');
	await expect(page.getByRole('heading', { name: 'Workouts' })).toBeVisible();
	await expect(page.locator('.count')).toContainText(/workouts? match/);
	const matches = async () =>
		Number((/\d+/.exec((await page.locator('.count').textContent()) ?? '') ?? ['0'])[0]);
	const rows = page.locator('ul li');
	await expect(rows.first()).toBeVisible();
	const shown = await rows.count();
	await expect(page.locator('svg[role="img"]')).toHaveCount(shown);

	const total = await matches();
	expect(total).toBeGreaterThanOrEqual(shown);

	// Filters live in one customize drawer, not on the page.
	await expect(page.getByLabel('Difficulty')).toBeHidden();
	const customize = page.getByRole('button', { name: 'Customize' });
	await customize.click();
	const drawer = page.getByRole('dialog', { name: 'Customize list' });
	await expect(drawer).toBeVisible();
	const box = await drawer.boundingBox();
	expect(box?.width).toBeLessThanOrEqual(360);
	await drawer.getByLabel('Difficulty').selectOption('hard');
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(drawer).toBeHidden();
	await expect(customize).toBeFocused();
	await expect(customize).toHaveText('Customize (1)');
	await expect(page.locator('.summary')).toHaveText('Rides · Hard');
	await expect(page.locator('.count')).not.toContainText(String(total));
	const hardCount = await matches();
	expect(hardCount).toBeGreaterThan(0);
	expect(hardCount).toBeLessThan(total);
	await expect(page.locator('svg[role="img"]')).toHaveCount(Math.min(hardCount, shown));

	await customize.click();
	await drawer.getByLabel('Sport').selectOption('run');
	await drawer.getByLabel('Difficulty').selectOption('easy');
	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await expect(page.locator('.summary')).toHaveText('Runs · Easy');
	await expect(page.locator('.count')).toContainText(/workouts? match/);
	expect(await matches()).toBeGreaterThan(0);

	await customize.click();
	await drawer.getByRole('button', { name: 'Clear filters' }).click();
	await expect(drawer.getByLabel('Difficulty')).toHaveValue('');
	await expect(drawer.getByLabel('Sport')).toHaveValue('run');
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(customize).toHaveText('Customize');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('workout detail shows the target profile chart and calibrated load', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/workouts');
	await page.getByRole('button', { name: 'Customize' }).click();
	const drawer = page.getByRole('dialog', { name: 'Customize list' });
	await drawer.getByLabel('Difficulty').selectOption('hard');
	await drawer.getByLabel('Longest').selectOption('60');
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(page.locator('.summary')).toHaveText('Rides · Hard · up to 60 min');
	await page.locator('ul li a').first().click();
	await expect(page.getByRole('region', { name: 'Target profile' })).toBeVisible();
	await expect(page.locator('canvas').first()).toBeVisible();

	const target = page
		.getByRole('region', { name: 'Target profile' })
		.getByRole('button', { name: 'Target' });
	await expect(target).toHaveAttribute('aria-pressed', 'true');
	await target.click();
	await expect(target).toHaveAttribute('aria-pressed', 'false');
	await target.click();
	await expect(target).toHaveAttribute('aria-pressed', 'true');

	const load = page.getByRole('region', { name: 'Training load' });
	await expect(load.getByText('TSS at threshold')).toBeVisible();
	await expect(load.getByText('Intensity factor')).toBeVisible();
	// The chart's data table: same segments, sortable, zones named rather than coloured.
	const steps = page.getByRole('table', { name: /Workout steps/ });
	await expect(steps.getByRole('row').nth(1)).toContainText(/\d+:\d{2}.*Z\d \w/);
	await steps.getByRole('button', { name: 'Target' }).click();
	await expect(steps.getByRole('columnheader', { name: 'Target' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);
	// The readout works from the keyboard as a slider over the workout's time.
	const chart = page.getByRole('slider', { name: /target profile/ });
	await chart.focus();
	await chart.press('ArrowRight');
	await expect(chart).toHaveAttribute('aria-valuetext', /^0:00 · .+ · Z\d$/);
	await chart.press('End');
	await expect(chart).not.toHaveAttribute('aria-valuenow', '0');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('cached workouts still render when the library chunks are unreachable', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/workouts');
	const first = page.locator('ul li a').first();
	const name = (await first.locator('.name').textContent()) ?? '';
	await first.click();
	await expect(page.getByRole('heading', { name: name.trim() })).toBeVisible();
	await expect(page.locator('canvas').first()).toBeVisible();

	await page.route('**/workouts/*.json.gz', (route) => route.abort());
	await page.reload();
	await expect(page.getByRole('heading', { name: name.trim() })).toBeVisible();
	await expect(page.locator('canvas').first()).toBeVisible();
	await expect(page.getByRole('table', { name: /Workout steps/ })).toContainText(/Z\d \w/);

	await page.goto('/workouts');
	await expect(page.getByText("Calibrated workouts aren't on this device yet")).toBeVisible();
	await expect(page.locator('.count')).toContainText(/workouts? match/);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('workouts pages stay within their 200 KB gzip payload budget', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	const bodies: Buffer[] = [];
	page.on('response', async (response) => {
		const url = response.url();
		if (
			(url.endsWith('.js') || url.includes('/deps/')) &&
			(url.includes('workouts') || url.includes('uplot'))
		) {
			try {
				bodies.push((await response.body()) as Buffer);
			} catch {
				// body no longer available; nothing to measure
			}
		}
	});
	await page.goto('/workouts');
	await page.locator('ul li a').first().click();
	await expect(page.locator('canvas').first()).toBeVisible();

	const gzip = await import('node:zlib').then((z) => z.gzipSync);
	const total = bodies.reduce((sum, body) => sum + gzip(body).length, 0);
	expect(total).toBeLessThan(200_000);
});
