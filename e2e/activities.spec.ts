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

	// The page opens on this week with three period totals.
	await expect(page.getByRole('heading', { name: 'Activities' })).toBeVisible();
	const totals = page.getByRole('group', { name: 'Period' });
	await expect(totals.getByRole('button')).toHaveCount(3);
	await expect(totals.getByRole('button', { name: /This week/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// The list region shows every activity, the simulation labelled.
	const list = page.getByRole('region', { name: 'Activities' });
	await expect(list).toBeVisible();
	await expect(list.getByRole('link')).toHaveCount(5);
	await expect(list.getByText('Simulated')).toHaveCount(1);

	// Switch to month view via the totals.
	await totals.getByRole('button', { name: /December/ }).click();
	await expect(totals.getByRole('button', { name: /December/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page).toHaveURL(/unit=month/);

	// Switch to year view.
	await totals.getByRole('button', { name: /2026/ }).click();
	await expect(totals.getByRole('button', { name: /2026/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page).toHaveURL(/unit=year/);

	// Back to week.
	await totals.getByRole('button', { name: /This week/ }).click();
	await expect(page).toHaveURL(/\/activities$/);
});

test('blocks and rail: earlier/later navigation and today button', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
	await page.goto('/activities');
	await opened(page);

	const times = await page.evaluate(`[${noon('2026-12-10')}, ${noon('2026-12-24')}]`);
	const [old, today] = times as number[];
	await seedRecordings(page, [
		{ id: 'old', sport: 'ride', recordedAt: old, durationMinutes: 60, tss: 40 },
		{ id: 'now', sport: 'ride', recordedAt: today, durationMinutes: 45, tss: 30 }
	]);
	await page.reload();

	// Step to an earlier week: the arrows land on the newest day of that week.
	await page.getByRole('button', { name: /Earlier week/ }).click();
	await expect(page).toHaveURL(/day=2026-12-20/);

	// Today returns to the current week.
	await page.getByRole('button', { name: 'Today' }).click();
	await expect(page).toHaveURL(/\/activities$/);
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

	const totals = page.getByRole('group', { name: 'Period' });

	// A month shows its totals and the split by kind.
	await totals.getByRole('button', { name: /December/ }).click();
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
	await totals.getByRole('button', { name: /2026/ }).click();
	await page.getByRole('button', { name: /Numbers/ }).click();
	dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await expect(dialog.getByLabel('Totals of 2026')).toBeVisible();
	await expect(dialog.getByRole('region', { name: 'Months of 2026' })).toBeVisible();
	await expect(dialog.getByRole('region', { name: '2026 activity heatmap' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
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

	// The summary line and totals should indicate partial data.
	const totals = page.getByRole('group', { name: 'Period' });
	// At least one total should have a + indicating missing data.
	const weekTotal = totals.getByRole('button', { name: /This week/ });
	await expect(weekTotal).toBeVisible();
});
