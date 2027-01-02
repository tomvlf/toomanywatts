// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
test('browse and reopen a saved workout on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/');
	// The first visit offers the Library; its button opens the Library on an effort.
	await page.getByRole('button', { name: 'Pick one', exact: true }).click();
	await expect(page).toHaveURL(/\/library$/);
	await expect(
		page.getByRole('group', { name: 'How hard' }).getByRole('button', { name: 'Medium' })
	).toHaveAttribute('aria-pressed', 'true');
	const workout = page.getByRole('region', { name: 'Workouts' }).getByRole('link').first();
	const name = await workout.locator('b').innerText();
	await workout.click();
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('create a run on mobile, correct the pace and reopen both targets', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	await page.getByRole('button', { name: 'Yours' }).click();
	await page.getByRole('link', { name: 'Create workout' }).click();
	await page.getByLabel('Workout name').fill('Lakeside loops');
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Minutes').fill('10');
	await page.getByLabel('Fastest').fill('6:15');
	await page.getByLabel('Slowest').fill('5:00');
	// The picture has only complete steps; the wrong pace is not one.
	const picture = page.getByRole('img', { name: 'The workout so far' });
	await expect(picture.locator('path')).toHaveCount(0);
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.locator('form').getByRole('alert')).toContainText('fastest first');
	await page.getByLabel('Fastest').fill('4:30');
	await expect(picture.locator('path')).toHaveCount(1);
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
	await page.getByRole('button', { name: 'Run', exact: true }).click();
	await page.getByRole('button', { name: 'Yours' }).click();
	const run = page.getByRole('link', { name: /Lakeside loops/ });
	await expect(run).toContainText('13 min');
	await run.click();
	await expect(page).toHaveURL(/\/workout\/[^/]+$/);
	await expect(page.getByRole('heading', { name: 'Lakeside loops' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('main')).toContainText(/Run\s*Time\s*13 min/);
	await expect(page.getByRole('main').getByRole('listitem')).toHaveText([
		/10 min.*4:30–5:00 min\/km/,
		/3 min.*115–130 bpm/
	]);
});

test('library shows effort and load, and narrows by effort, length and sport', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	const answer = page.getByRole('region', { name: 'Workouts' });
	const pick = answer.getByRole('link').first();
	const rows = answer.getByRole('listitem');
	await expect(pick).toHaveAccessibleName(/, Tempo, 1 h, \d+ load$/);

	await page.getByRole('button', { name: 'Hard', exact: true }).click();
	await page.getByLabel('How long').fill('45');
	await expect(pick).toHaveAccessibleName(/, (Sweet spot|Threshold|VO2 max), 4\d min, \d+ load$/);
	// Workouts share names and lengths, so every row names its effort and draws its steps.
	const count = await rows.count();
	expect(count).toBeGreaterThan(2);
	await expect(rows.filter({ hasText: /Sweet spot|Threshold|VO2 max/ })).toHaveCount(count);
	await expect(rows.locator('svg path:first-child')).toHaveCount(count);

	await page.getByRole('button', { name: 'Run', exact: true }).click();
	await page.getByRole('button', { name: 'Easy', exact: true }).click();
	await expect(pick).toHaveAccessibleName(/, (Endurance|Recovery), .+, \d+ load$/);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('the road is the slider: drag, keys, another pick, and Back keeps the question', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto('/library');
	const time = page.getByRole('slider', { name: 'How long' });
	const pick = page.getByRole('region', { name: 'Workouts' }).getByRole('link').first();
	await expect(pick).toHaveAccessibleName(/, 1 h, \d+ load$/);

	// The thumb is where you are on the road; the page says how much room the road leaves at its ends.
	await expect(page.locator('.ask > canvas')).toHaveClass(/there/);
	const box = (await time.boundingBox())!;
	const edge = await time.evaluate((slider) =>
		parseFloat(getComputedStyle(slider).getPropertyValue('--edge'))
	);
	const at = (share: number) => box.x + edge + share * (box.width - edge * 2);
	const middle = box.y + box.height / 2;
	await page.mouse.move(at(40 / 160), middle);
	await page.mouse.down();
	await page.mouse.move(at(100 / 160), middle, { steps: 6 });
	await page.mouse.up();
	await expect(time).toHaveAttribute('aria-valuetext', '2 h');
	await time.press('ArrowRight');
	await expect(time).toHaveAttribute('aria-valuetext', '2 h 05');
	await time.press('End');
	await expect(time).toHaveAttribute('aria-valuetext', '3 h or more');
	await time.fill('90');

	await page.getByRole('button', { name: 'All out', exact: true }).click();
	const before = await pick.getAttribute('href');
	const another = page.getByRole('button', { name: 'Another' });
	await another.press('Enter');
	await expect(pick).not.toHaveAttribute('href', before!);
	await expect(another).toBeFocused();

	await pick.click();
	await expect(page).toHaveURL(/\/workout\//);
	await page.goBack();
	await expect(time).toHaveAttribute('aria-valuetext', '1 h 30');
	await expect(page.getByRole('button', { name: 'All out', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(errors).toEqual([]);
});

test('library search reads effort, time and load, and works by keyboard on mobile', async ({
	page
}) => {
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
	await expect(rows.filter({ hasText: /Sweet spot|Threshold|VO2 max/ })).toHaveCount(24);
	const hard = await matches();
	await field.fill('hard load 60');
	await expect(search.getByRole('button', { name: 'Remove Load 60' })).toBeVisible();
	const both = await matches();
	expect(both).toBeGreaterThan(0);
	expect(both).toBeLessThan(hard);
	// The dialog sits above the page, so the page's own width says nothing about it.
	expect(await search.evaluate((el) => [el.clientWidth, el.scrollWidth])).toEqual([360, 360]);

	// A term removes itself, by keyboard too, without opening a workout.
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
	await expect(page.getByRole('main')).toContainText(/Load\s*(5[5-9]|6[0-5])\b/);
});

test('workout detail shows the target profile chart and calibrated load', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	await page.getByRole('button', { name: 'Hard', exact: true }).click();
	// The first pick opens its details too, not only the rows below it.
	const pick = page.getByRole('region', { name: 'Workouts' }).getByRole('link').first();
	const pickedLoad = /(\d+) load/.exec(await pick.innerText())![1]!;
	await pick.click();
	const chart = page.getByRole('slider', { name: /target profile/ });
	await expect(chart.locator('svg')).toBeVisible();

	await expect(page.getByRole('main')).toContainText(new RegExp(`Load\\s*${pickedLoad}\\b`));
	await expect(page.getByText('Intensity factor')).toBeVisible();
	// The steps carry the chart's text alternative: zones named, not only coloured.
	const steps = page.getByRole('region', { name: 'Steps' });
	await expect(steps.getByRole('listitem').first()).toContainText(/\d+:\d{2}.*Z\d \w/);
	await expect(page.getByRole('table')).toHaveCount(0);
	// The readout works from the keyboard as a slider over the workout's time.
	await chart.focus();
	await chart.press('ArrowRight');
	await expect(chart).toHaveAttribute('aria-valuetext', /^0:00 · .+ · Z\d$/);
	await chart.press('End');
	await expect(chart).not.toHaveAttribute('aria-valuenow', '0');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('cached workouts still render when the library chunks are unreachable', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	await page.getByRole('region', { name: 'Workouts' }).getByRole('link').first().click();
	const shape = page.getByRole('slider', { name: /target profile/ }).locator('svg');
	await expect(shape).toBeVisible();
	const opened = page.url();

	await page.route('**/workouts/*.json.gz', (route) => route.abort());
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(shape).toBeVisible();
	await expect(page.getByRole('region', { name: 'Steps' })).toContainText(/Z\d \w/);

	// The library says what is missing and still lists what is on the device.
	await page.goto('/library');
	await expect(page.getByText('The library is not on this device yet.')).toBeVisible();
	const answer = page.getByRole('region', { name: 'Workouts' });
	await expect(answer.getByRole('link', { name: /Tempo repeats/ })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await answer.locator(`a[href="${new URL(opened).pathname}"]`).click();
	await expect(page.getByRole('slider', { name: /target profile/ }).locator('svg')).toBeVisible();

	// Reachable again: trying again brings the library back without a reload.
	await page.goBack();
	await expect(page.getByText('The library is not on this device yet.')).toBeVisible();
	await page.unroute('**/workouts/*.json.gz');
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('workouts pages stay within their 200 KB gzip payload budget', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	const bodies: Buffer[] = [];
	page.on('response', async (response) => {
		const url = response.url();
		if ((url.endsWith('.js') || url.includes('/deps/')) && url.includes('workouts')) {
			try {
				bodies.push((await response.body()) as Buffer);
			} catch {
				// body no longer available; nothing to measure
			}
		}
	});
	await page.goto('/workouts');
	await page.locator('main ul li a').first().click();
	await expect(page.getByRole('slider', { name: /target profile/ }).locator('svg')).toBeVisible();

	const gzip = await import('node:zlib').then((z) => z.gzipSync);
	const total = bodies.reduce((sum, body) => sum + gzip(body).length, 0);
	expect(total).toBeLessThan(200_000);
});
