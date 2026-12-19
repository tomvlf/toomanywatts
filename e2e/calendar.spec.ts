// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'en-GB' });

const NOW = Date.UTC(2026, 11, 16, 12); // Wednesday of ISO week 51 (14 to 20 December 2026)

/** One plan week with every session status, a goal on Sunday and two done activities. */
async function seedWeek(page: Page) {
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction(
			['coaching.plan', 'coaching.audit', 'analysis.recordings'],
			'readwrite'
		);
		const session = (
			id: string,
			date: string,
			status: string,
			minutes: number,
			estimatedTss: number | null,
			extra: Record<string, unknown> = {}
		) => ({
			id,
			date,
			status,
			phase: 'base',
			workoutId: 'easy-30',
			minutes,
			intensity: 'easy',
			estimatedTss,
			appliedRules: [],
			...extra
		});
		tx.objectStore('coaching.plan').put({
			id: 'cal-plan',
			goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-20', priority: 'A' },
			startDate: '2026-12-14',
			generatedAt: Date.now(),
			revision: 1,
			phase: 'base',
			periodization: 'linear',
			volumeTier: 'low',
			availability: [],
			polarizationTargets: null,
			evidence: {
				asOf: null,
				sufficiency: 'missing',
				ftpWatts: null,
				recentWeeklyMinutes: null,
				recentWeeklyTss: null,
				longestSessionMinutes: null
			},
			confidence: 'low',
			weeks: [
				{
					id: 'cal-week',
					startDate: '2026-12-14',
					endDate: '2026-12-20',
					phase: 'base',
					targetMinutes: 240,
					scheduledMinutes: 240,
					targetTss: null,
					scheduledTss: null,
					rampRate: 0,
					sessions: [
						session('mon', '2026-12-14', 'completed', 60, 50, {
							completedBy: { recordingId: 'cal-ride', match: 'same-day' }
						}),
						session('tue', '2026-12-15', 'missed', 45, 35),
						session('wed', '2026-12-16', 'planned', 30, null),
						session('fri', '2026-12-18', 'withheld', 45, 60, { intensity: 'hard' }),
						session('sat', '2026-12-19', 'planned', 60, 45, { sport: 'run' })
					],
					appliedRules: []
				}
			],
			workoutIds: ['easy-30'],
			appliedRules: []
		});
		tx.objectStore('coaching.audit').put({
			id: 'cal-generated',
			planId: 'cal-plan',
			at: Date.now(),
			kind: 'plan-generated',
			confidence: 'low',
			explanation: 'Plan saved for the calendar.',
			appliedRules: []
		});
		const recordings = tx.objectStore('analysis.recordings');
		recordings.put({
			id: 'cal-run',
			sport: 'run',
			loadMethod: 'rTSS',
			recordedAt: Date.UTC(2026, 11, 13, 10),
			durationMinutes: 30,
			tss: 35
		});
		recordings.put({
			id: 'cal-ride',
			sport: 'ride',
			loadMethod: 'powerTSS',
			recordedAt: Date.UTC(2026, 11, 14, 10),
			durationMinutes: 55,
			tss: 48,
			thresholds: { ftp: 250 }
		});
		recordings.put({
			id: 'cal-extra',
			sport: 'ride',
			loadMethod: 'powerTSS',
			recordedAt: Date.UTC(2026, 11, 17, 10),
			durationMinutes: 40,
			tss: null,
			thresholds: { ftp: 250 }
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	});
}

/** Open the calendar on the seeded plan; it opens on the month, `week` switches to Week. */
async function openSeeded(page: Page, view: 'month' | 'week' = 'month') {
	await page.addInitScript((now) => {
		Date.now = () => now;
	}, NOW);
	await page.goto('/calendar');
	await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible();
	// The database exists once the calendar has read it.
	await expect(page.getByText(/No plan/)).toBeVisible();
	await seedWeek(page);
	await page.reload();
	if (view === 'week') {
		await page.getByRole('button', { name: 'Week', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Week 51', exact: true })).toBeVisible();
	}
}

test('the week view shows each day against the plan and the week column sums it', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page, 'week');

	await expect(page.getByText('14 Dec – 20 Dec 2026')).toBeVisible();
	const legend = page.getByRole('list', { name: 'Session status' });

	await expect(legend).toContainText('Done');
	await expect(legend).toContainText('Missed');

	const days = page.locator('.days > li');
	await expect(days).toHaveCount(7);
	// Done against planned per day; a day with only a done ride says so, never a zero plan.
	await expect(days.nth(0)).toContainText('55 / 60 min');
	await expect(days.nth(0)).toContainText('Done · Ride easy');
	await expect(days.nth(1)).toContainText('Missed · Ride easy');
	await expect(days.nth(2)).toHaveAttribute('aria-current', 'date');
	await expect(days.nth(2)).toContainText('Today');
	await expect(days.nth(2)).toContainText('load --');
	await expect(days.nth(3)).toContainText('40 min done');
	await expect(days.nth(4)).toContainText('Held back · Ride hard');
	await expect(days.nth(5)).toContainText('Planned · Run easy');
	await expect(days.nth(6)).toContainText('Goal: Winter fondo (A)');

	const totals = page.getByRole('complementary', { name: 'Week 51 totals' });
	await expect(totals).toContainText('W51');
	await expect(totals).toContainText('95 / 240 min');
	// One planned session has no load estimate: the total says so instead of passing as complete.
	await expect(totals).toContainText('48 / 190 (1 of 5 unknown)');
	await expect(totals).toContainText('1 done, 1 missed, 1 held back of 5');
	if (process.env.CALENDAR_SHOTS)
		await page.screenshot({ path: `${process.env.CALENDAR_SHOTS}/week.png`, fullPage: true });

	await page.getByRole('button', { name: 'Next week' }).click();
	await expect(page.getByRole('heading', { name: 'Week 52', exact: true })).toBeVisible();
	await expect(page).toHaveURL(/week=2026-12-21/);
	await page.getByRole('button', { name: 'This week' }).click();
	await expect(page.getByRole('heading', { name: 'Week 51', exact: true })).toBeVisible();
});

test('a session the coach paired by day can be unlinked and reopens', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page, 'week');
	const monday = page.locator('.days > li').nth(0);
	await expect(monday).toContainText('Done · Ride easy');
	await monday.getByRole('button', { name: 'Unlink' }).click();
	await expect(monday).toContainText('Planned · Ride easy');
	await expect(monday.getByRole('button', { name: 'Unlink' })).toHaveCount(0);
	// The ride stays on its day; only the pairing is undone, and stays undone after a reload.
	await expect(monday).toContainText('55 / 60 min');
	await page.reload();
	await expect(page.locator('.days > li').nth(0)).toContainText('Planned · Ride easy');
});

test('the month view is one grid of weeks and keeps the period when switching', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page, 'week');
	await page.getByRole('button', { name: 'Month', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Month', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page).toHaveURL(/month=2026-12/);
	const grid = page.getByRole('table', { name: 'December 2026' });
	await expect(grid.locator('tbody tr')).toHaveCount(5);
	await expect(grid.getByRole('columnheader')).toHaveText([
		'Mon',
		'Tue',
		'Wed',
		'Thu',
		'Fri',
		'Sat',
		'Sun',
		'Week'
	]);
	await expect(page.getByRole('group', { name: 'Week 51 totals' })).toContainText('95 / 240 min');
	const today = grid.locator('td.today');
	await expect(today.getByRole('link', { name: 'Wednesday 16 December' })).toHaveAttribute(
		'aria-current',
		'date'
	);
	await expect(today.locator('.chip')).toContainText('30 min · load --');
	await expect(grid.locator('td.outside')).toHaveCount(4);
	if (process.env.CALENDAR_SHOTS)
		await page.screenshot({ path: `${process.env.CALENDAR_SHOTS}/month.png`, fullPage: true });
	await page.getByRole('button', { name: 'Week', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Week 51', exact: true })).toBeVisible();
});

test('a phone month shows dots, and a day opens its week', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await openSeeded(page);
	// The calendar opens on the month; the switch reads Week, then Month.
	const views = page.getByRole('group', { name: 'View' }).getByRole('button');
	await expect(views).toHaveText(['Week', 'Month']);
	await expect(views.nth(1)).toHaveAttribute('aria-pressed', 'true');
	const grid = page.getByRole('table', { name: 'December 2026' });
	await expect(grid.locator('td.today .dot')).toHaveCount(1);
	await expect(grid.locator('td.today .dots')).toContainText('Planned Ride');
	await expect(grid.locator('td.today .chips')).toBeHidden();
	if (process.env.CALENDAR_SHOTS)
		await page.screenshot({
			path: `${process.env.CALENDAR_SHOTS}/phone-month.png`,
			fullPage: true
		});
	await grid.getByRole('link', { name: 'Friday 18 December' }).click();
	await expect(page.getByRole('heading', { name: 'Week 51', exact: true })).toBeVisible();
	await expect(page).toHaveURL(/week=2026-12-14/);
});

test('a phone lists only the days with something on them', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await openSeeded(page, 'week');
	await expect(page.getByText('Wed 16 Dec')).toBeVisible();
	await expect(page.locator('.days > li').nth(6)).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'Week 51 totals' })).toBeVisible();
	if (process.env.CALENDAR_SHOTS)
		await page.screenshot({ path: `${process.env.CALENDAR_SHOTS}/phone.png`, fullPage: true });
});
