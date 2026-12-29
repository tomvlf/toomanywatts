// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Seed saved recording summaries after the app opened tmw; no samples are needed. */
async function seedRecordings(page: Page, rows: readonly Record<string, unknown>[]) {
	await page.evaluate(async (seed) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			for (const row of seed) tx.objectStore('analysis.recordings').put(row);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rows);
}

/**
 * The empty state only renders once the app has opened tmw with its schema. Seeding
 * before that would create an empty database and break the app's own upgrade.
 */
async function opened(page: Page) {
	await expect(page.getByText('Your first activity goes here')).toBeVisible();
}

/** Local noon of a calendar day, so the browser's time zone cannot move it. */
const noon = (day: string) => `new Date('${day}T12:00:00').getTime()`;

test('blocks and rail: totals switch periods, list shows every activity', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(
		`[${noon('2026-12-22')}, ${noon('2026-12-23')}, ${noon('2026-12-23')}, ${noon('2026-11-15')}]`
	);
	const [mon, tue, tueLater, nov] = times as number[];
	await seedRecordings(page, [
		{
			id: 'r1',
			sport: 'ride',
			recordedAt: mon,
			durationMinutes: 60,
			tss: 40,
			summary: { distanceM: 25000, movingSeconds: 3600 }
		},
		{
			id: 'r2',
			sport: 'ride',
			recordedAt: tue,
			durationMinutes: 90,
			tss: 80,
			summary: { distanceM: 40000, movingSeconds: 5400 }
		},
		{
			id: 'r3',
			sport: 'run',
			recordedAt: tueLater + 3_600_000,
			durationMinutes: 30,
			tss: null,
			summary: { distanceM: 8000, movingSeconds: 1800 }
		},
		{
			id: 'old',
			sport: 'ride',
			recordedAt: nov,
			durationMinutes: 120,
			tss: 100,
			summary: { distanceM: 60000, movingSeconds: 7200 }
		},
		{
			id: 'sim',
			sport: 'ride',
			recordedAt: mon + 3_600_000,
			durationMinutes: 20,
			tss: 15,
			simulated: true
		}
	]);
	await page.reload();

	// The tab already names the page: keep its heading for assistive technology, not on screen.
	const title = page.getByRole('heading', { name: 'Activities', includeHidden: true });
	await expect(title).toHaveCount(1);
	await expect(title).toHaveCSS('clip-path', 'inset(50%)');
	// The page opens on the full list, without a chart or a week total.
	const views = page.getByRole('group', { name: 'Activities view' });
	await expect(views.getByRole('button')).toHaveCount(3);
	await expect(views.getByRole('button', { name: /^List/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(views.getByRole('button', { name: /This week/ })).toHaveCount(0);
	await expect(page.locator('canvas')).toHaveCount(0);

	// The list region shows every activity, the simulation labelled.
	const list = page.getByRole('region', { name: 'Activities' });
	await expect(list).toBeVisible();
	await expect(list.getByRole('link')).toHaveCount(5);
	await expect(list.getByText('Simulated')).toHaveCount(1);

	// Switch to month view via the explicit views switch.
	await views.getByRole('button', { name: /^Month/ }).click();
	await expect(views.getByRole('button', { name: /^Month/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page).toHaveURL(/unit=month/);

	// Switch to year view.
	await views.getByRole('button', { name: /^Year/ }).click();
	await expect(views.getByRole('button', { name: /^Year/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page).toHaveURL(/unit=year/);

	// Back to the uncharted list.
	await views.getByRole('button', { name: /^List/ }).click();
	await expect(page).toHaveURL(/\/activities$/);
	await expect(page.locator('canvas')).toHaveCount(0);
});

test('blocks and rail: earlier/later navigation and today button', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(`[${noon('2026-11-10')}, ${noon('2026-12-24')}]`);
	const [old, today] = times as number[];
	await seedRecordings(page, [
		{ id: 'old', sport: 'ride', recordedAt: old, durationMinutes: 60, tss: 40 },
		{ id: 'now', sport: 'ride', recordedAt: today, durationMinutes: 45, tss: 30 }
	]);
	await page.reload();

	// Month keeps its own earlier/later navigation; List does not show week arrows.
	const views = page.getByRole('group', { name: 'Activities view' });
	await views.getByRole('button', { name: /^Month/ }).click();
	await page.getByRole('button', { name: /Earlier month/ }).click();
	await expect(page).toHaveURL(/day=2026-11-30/);

	// Today returns to the current month, not to a week.
	await page.getByRole('button', { name: 'Today' }).click();
	await expect(page).toHaveURL(/unit=month/);
	await expect(page).not.toHaveURL(/day=/);
});

test('blocks and rail: numbers dialog shows totals and month breakdown for year', async ({
	page
}) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(
		`[${noon('2026-06-15')}, ${noon('2026-12-20')}, ${noon('2025-03-10')}]`
	);
	const [jun, dec, oldYear] = times as number[];
	await seedRecordings(page, [
		{
			id: 'jun',
			sport: 'ride',
			recordedAt: jun,
			durationMinutes: 60,
			tss: 40,
			summary: { distanceM: 30000, movingSeconds: 3600 }
		},
		{
			id: 'dec',
			sport: 'run',
			recordedAt: dec,
			durationMinutes: 30,
			tss: 20,
			summary: { distanceM: 8000, movingSeconds: 1800 }
		},
		{
			id: 'old',
			sport: 'ride',
			recordedAt: oldYear,
			durationMinutes: 90,
			tss: 60,
			summary: { distanceM: 45000, movingSeconds: 5400 }
		}
	]);
	await page.reload();

	const views = page.getByRole('group', { name: 'Activities view' });

	// A month shows its totals and the split by kind.
	await views.getByRole('button', { name: /^Month/ }).click();
	await page.getByRole('button', { name: /Numbers/ }).click();
	let dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('dt').filter({ hasText: 'Time' })).toBeVisible();
	await expect(dialog.locator('dt').filter({ hasText: 'Distance' })).toBeVisible();
	await expect(dialog.getByText('Active days')).toBeVisible();

	// Close with Escape.
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	// A year adds the month breakdown and the heatmap.
	await views.getByRole('button', { name: /^Year/ }).click();
	await page.getByRole('button', { name: /Numbers/ }).click();
	dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await expect(dialog.getByLabel('Totals of 2026')).toBeVisible();
	await expect(dialog.getByRole('region', { name: 'Months of 2026' })).toBeVisible();
	await expect(dialog.getByRole('region', { name: '2026 activity heatmap' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();

	// A heatmap day uses the same activity link, never the retired week view.
	await page.getByRole('button', { name: /^Numbers/ }).click();
	dialog = page.getByRole('dialog');
	await dialog.locator('[data-day="2026-12-20"]').click();
	await expect(page).toHaveURL(/\/activity\/dec$/);
});

test('blocks and rail: search dialog finds activities by text and filters', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(
		`[${noon('2026-06-15')}, ${noon('2026-12-20')}, ${noon('2026-12-22')}]`
	);
	const [jun, dec, dec2] = times as number[];
	await seedRecordings(page, [
		{
			id: 'gravel',
			name: 'Gravel adventure',
			sport: 'ride',
			recordedAt: jun,
			durationMinutes: 120,
			tss: 80,
			summary: { distanceM: 80000, movingSeconds: 7200 }
		},
		{
			id: 'run',
			name: 'Morning run',
			sport: 'run',
			recordedAt: dec,
			durationMinutes: 30,
			tss: 20,
			summary: { distanceM: 8000, movingSeconds: 1800 }
		},
		{
			id: 'ride',
			name: 'Evening ride',
			sport: 'ride',
			recordedAt: dec2,
			durationMinutes: 45,
			tss: 30,
			summary: { distanceM: 20000, movingSeconds: 2700 }
		}
	]);
	await page.reload();

	// Open search.
	await page.getByRole('button', { name: 'Search' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();

	// All activities shown initially.
	await expect(dialog.getByRole('link')).toHaveCount(3);

	// Search by title.
	await dialog.getByRole('searchbox').fill('gravel');
	await expect(dialog.getByRole('link')).toHaveCount(1);
	await expect(dialog.getByText('Gravel adventure')).toBeVisible();

	// Clear and search by sport.
	await dialog.getByRole('searchbox').fill('run');
	await expect(dialog.getByRole('link')).toHaveCount(1);
	await expect(dialog.getByText('Morning run')).toBeVisible();

	// No matches.
	await dialog.getByRole('searchbox').fill('zzzzz');
	await expect(dialog.getByText('No matches')).toBeVisible();

	// Clear search, close dialog.
	await dialog.getByRole('searchbox').fill('');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
});

test('blocks and rail: sport filter buttons hide and show activities', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(`[${noon('2026-12-22')}, ${noon('2026-12-23')}]`);
	const [ride, run] = times as number[];
	await seedRecordings(page, [
		{ id: 'ride', sport: 'ride', recordedAt: ride, durationMinutes: 60, tss: 40 },
		{ id: 'run', sport: 'run', recordedAt: run, durationMinutes: 30, tss: 20 }
	]);
	await page.reload();

	// Sport buttons appear when there are multiple sports.
	const sportGroup = page.getByRole('group', { name: 'Sports' });
	await expect(sportGroup).toBeVisible();
	await expect(sportGroup.getByRole('button')).toHaveCount(2);

	// Hide rides.
	await sportGroup.getByRole('button', { name: 'Ride' }).click();
	const list = page.getByRole('region', { name: 'Activities' });
	await expect(list.getByRole('link')).toHaveCount(1);

	// Show rides again.
	await sportGroup.getByRole('button', { name: 'Ride' }).click();
	await expect(list.getByRole('link')).toHaveCount(2);
});

test('blocks and rail: keyboard navigation on the rail', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(
		`[${noon('2026-12-20')}, ${noon('2026-06-15')}, ${noon('2025-03-10')}]`
	);
	const [dec, jun, old] = times as number[];
	await seedRecordings(page, [
		{ id: 'dec', sport: 'ride', recordedAt: dec, durationMinutes: 60, tss: 40 },
		{ id: 'jun', sport: 'ride', recordedAt: jun, durationMinutes: 90, tss: 60 },
		{ id: 'old', sport: 'ride', recordedAt: old, durationMinutes: 120, tss: 80 }
	]);
	await page.reload();

	// Focus the rail and navigate with keys.
	const rail = page.getByRole('slider', { name: 'Month' });
	await rail.focus();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expect(page).toHaveURL(/day=/);

	// Home goes to the newest month.
	await page.keyboard.press('Home');
	await expect(page).toHaveURL(/\/activities/);
});

test('blocks and rail: undated activities appear under No date', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(`[${noon('2026-12-22')}]`);
	const [dated] = times as number[];
	await seedRecordings(page, [
		{ id: 'dated', sport: 'ride', recordedAt: dated, durationMinutes: 60, tss: 40 },
		{ id: 'undated', sport: 'run', recordedAt: null, durationMinutes: 30, tss: null }
	]);
	await page.reload();

	const list = page.getByRole('region', { name: 'Activities' });
	await expect(list.getByText('No date')).toBeVisible();
	await expect(list.getByRole('link')).toHaveCount(2);
});

test('blocks and rail: missing values show -- and partial totals show +', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(`[${noon('2026-12-22')}, ${noon('2026-12-23')}]`);
	const [full, partial] = times as number[];
	await seedRecordings(page, [
		{
			id: 'full',
			sport: 'ride',
			recordedAt: full,
			durationMinutes: 60,
			tss: 40,
			summary: { distanceM: 30000, movingSeconds: 3600, elevationGainM: 300 }
		},
		{
			id: 'partial',
			sport: 'ride',
			recordedAt: partial,
			durationMinutes: 45,
			tss: null,
			summary: { distanceM: null, movingSeconds: null, elevationGainM: null }
		}
	]);
	await page.reload();

	// The chart summary says that part of the distance is missing, and so does the sheet.
	await page
		.getByRole('group', { name: 'Activities view' })
		.getByRole('button', { name: /^Month/ })
		.click();
	const numbers = page.getByRole('button', { name: /^Numbers/ });
	await expect(numbers).toContainText('30 km+');
	await expect(numbers).toContainText('at least 30 km');
	await numbers.click();
	await expect(page.getByRole('dialog').getByText('1 not measured').first()).toBeVisible();
});

test('month days open activities and retired week links open the list', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(
		`[${noon('2026-12-22')}, ${noon('2026-12-23')}, ${noon('2026-12-23')}]`
	);
	const [single, first, second] = times as number[];
	await seedRecordings(page, [
		{ id: 'single', sport: 'ride', recordedAt: single, durationMinutes: 60, tss: 40 },
		{
			id: 'single-sim',
			sport: 'ride',
			recordedAt: single + 3_600_000,
			durationMinutes: 10,
			simulated: true
		},
		{ id: 'first', sport: 'ride', recordedAt: first, durationMinutes: 90, tss: 80 },
		{ id: 'second', sport: 'run', recordedAt: second + 3_600_000, durationMinutes: 30, tss: 20 },
		{
			id: 'multi-sim',
			sport: 'run',
			recordedAt: second + 7_200_000,
			durationMinutes: 10,
			simulated: true
		}
	]);
	await page.reload();

	const views = page.getByRole('group', { name: 'Activities view' });
	await views.getByRole('button', { name: /^Month/ }).click();
	await expect(page.getByRole('button', { name: /Thursday 24 December/ })).toBeDisabled();
	await expect(page.getByRole('button', { name: /Thursday 24 December/ })).toBeInViewport();

	// One real activity goes straight to its detail page, even with a simulated companion.
	await page.getByRole('button', { name: /Tuesday 22 December/ }).click();
	await expect(page).toHaveURL(/\/activity\/single$/);
	await page.goBack();
	await expect(page).toHaveURL(/unit=month/);

	// Several real activities open the day sheet; its simulated companion stays in the full list.
	await page.getByRole('button', { name: /Wednesday 23 December/ }).click();
	const dialog = page.getByRole('dialog', { name: 'Wednesday 23 December 2026' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('link')).toHaveCount(2);
	await expect(dialog.getByText('Simulated')).toHaveCount(0);
	await dialog.getByRole('link').first().click();
	await expect(page).toHaveURL(/\/activity\//);

	// The Numbers heatmap replaces its sheet with the same filtered multi-activity day sheet.
	await page.goto('/activities?unit=year&day=2026-12-01');
	await page.getByRole('button', { name: /^Numbers/ }).click();
	const numbers = page.getByRole('dialog');
	await numbers.locator('[data-day="2026-12-23"]').click();
	const daySheet = page.getByRole('dialog', { name: 'Wednesday 23 December 2026' });
	await expect(daySheet).toBeVisible();
	await expect(daySheet.getByRole('link')).toHaveCount(2);
	await expect(daySheet.getByText('Simulated')).toHaveCount(0);
	await daySheet.getByRole('link').first().click();
	await expect(page).toHaveURL(/\/activity\//);
	await page.goBack();
	await expect(daySheet).toBeVisible();
	await expect(daySheet.getByRole('link')).toHaveCount(2);
	await expect(daySheet.getByRole('heading')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(daySheet).toHaveCount(0);

	// An empty heatmap day gives an explicit result, including from the keyboard.
	await page.getByRole('button', { name: /^Numbers/ }).click();
	const emptyNumbers = page.getByRole('dialog');
	const emptyDay = emptyNumbers.locator('[data-day="2026-12-21"]');
	await emptyDay.focus();
	await page.keyboard.press('Enter');
	const emptySheet = page.getByRole('dialog', { name: 'Monday 21 December 2026' });
	await expect(emptySheet).toBeVisible();
	await expect(emptySheet.getByRole('status')).toHaveText('No activities');
	await expect(emptySheet.getByRole('link')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(emptySheet).toHaveCount(0);

	// A bookmark for the removed week view is a list, never a week chart.
	await page.goto('/activities?unit=week&day=2026-12-22');
	await expect(views.getByRole('button', { name: /^List/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.locator('canvas')).toHaveCount(0);
	await expect(page).not.toHaveURL(/unit=week/);

	await page.goto('/activities?view=week&day=2026-12-22');
	await expect(views.getByRole('button', { name: /^List/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.locator('canvas')).toHaveCount(0);
	await expect(page).not.toHaveURL(/view=week/);
});

/** 260 rides, one a day, of which every 26th has another name. */
async function seedLongHistory(page: Page) {
	await page.goto('/activities');
	await opened(page);
	const start = (await page.evaluate(noon('2025-01-01'))) as number;
	await seedRecordings(
		page,
		Array.from({ length: 260 }, (_, day) => ({
			id: `r${day}`,
			name: day % 26 ? `Loop ${String(day).padStart(3, '0')}` : `Other ${day}`,
			sport: 'ride',
			recordedAt: start + day * 86_400_000,
			durationMinutes: 60,
			tss: 50
		}))
	);
	await page.reload();
}

test('Back from an activity restores the search, the order and the place in the table', async ({
	page
}) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await seedLongHistory(page);
	await page.getByRole('button', { name: 'Search' }).click();
	const dialog = page.getByRole('dialog', { name: 'Search' });
	await dialog.getByRole('searchbox').fill('loop');
	const rows = dialog.locator('tbody tr');
	const title = dialog.getByRole('columnheader', { name: 'Title' });
	await title.getByRole('button').click();
	await dialog.getByRole('button', { name: 'Show more (150 left)' }).click();
	await expect(rows).toHaveCount(200);

	const link = rows.nth(170).getByRole('link');
	await link.scrollIntoViewIfNeeded();
	const name = await link.textContent();
	const before = await dialog.evaluate((element) => element.scrollTop);
	expect(before).toBeGreaterThan(1000);
	await link.click();
	await expect(page).toHaveURL(/\/activity\//);
	// What the rider typed stays out of the address.
	await page.goBack();
	await expect(page).toHaveURL(/\/activities(?!.*loop)/);
	await expect(dialog.getByRole('searchbox')).toHaveValue('loop');
	await expect(title).toHaveAttribute('aria-sort', 'ascending');
	await expect(rows).toHaveCount(200);
	await expect(link).toHaveText(name!);
	await expect.poll(() => dialog.evaluate((element) => element.scrollTop)).toBe(before);

	// Another search starts the table at its first page.
	await dialog.getByRole('searchbox').fill('');
	await expect(rows).toHaveCount(100);
});

test('closing a sheet leaves the page once: Back then goes to the page before it', async ({
	page
}) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await seedLongHistory(page);
	await page.goto('/settings');
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Activities' })
		.click();
	const search = page.getByRole('button', { name: 'Search' });
	const dialog = page.getByRole('dialog');

	await search.click();
	await expect(dialog.getByRole('searchbox')).toBeFocused();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(search).toBeFocused();

	// Back closes the sheet and keeps the page.
	await search.click();
	await expect(dialog).toBeVisible();
	await page.goBack();
	await expect(dialog).toHaveCount(0);
	await expect(page).toHaveURL(/\/activities/);

	await page.goBack();
	await expect(page).toHaveURL(/\/settings/);
});

test('nothing in the Search and Numbers sheets is cut off', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await seedLongHistory(page);
	await page.goto('/activities?unit=year&day=2025-06-01');
	for (const width of [1280, 390, 360]) {
		await page.setViewportSize({ width, height: 800 });
		for (const name of ['Search', /^Numbers/]) {
			await page.getByRole('button', { name }).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog).toBeVisible();
			if (name === 'Search') await dialog.getByRole('button', { name: 'Filters' }).click();
			await expect
				.poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth))
				.toBeLessThanOrEqual(0);
			await page.keyboard.press('Escape');
			await expect(dialog).toHaveCount(0);
		}
	}
});
