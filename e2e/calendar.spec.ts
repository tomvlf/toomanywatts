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

/** Open the calendar on the seeded plan: this month, today chosen. */
async function openSeeded(page: Page) {
	await page.addInitScript((now) => {
		Date.now = () => now;
	}, NOW);
	await page.goto('/calendar');
	// Nothing is seeded yet: the empty state proves the first read and the activities read ran.
	await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();
	await seedWeek(page);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'December', level: 1 })).toBeVisible();
}

const day = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('the month shows every status, the chosen week line and the flag', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);

	await expect(page).toHaveURL(/\/calendar\?day=2026-12-16$/);
	// The week of the chosen day: done of planned, and the flag counts to the goal.
	await expect(page.locator('main')).toContainText('This week: 1 h 35 of 3 h 15');
	await expect(page.getByRole('button', { name: '4 days' })).toBeVisible();

	// Every status speaks for itself on its day button.
	await expect(day(page, 'Sunday 13 December: Hard run, 30 min, done')).toBeVisible();
	await expect(day(page, 'Monday 14 December: Easy ride, 55 min, done')).toBeVisible();
	await expect(day(page, 'Tuesday 15 December: Easy ride, 45 min, not done')).toBeVisible();
	const today = day(page, 'Wednesday 16 December: Easy ride, 30 min, planned');
	await expect(today).toHaveAttribute('aria-pressed', 'true');
	await expect(today).toHaveAttribute('tabindex', '0');
	await expect(day(page, 'Thursday 17 December: Ride, 40 min, done')).toBeVisible();
	await expect(day(page, 'Friday 18 December: Hard ride, 45 min, held back')).toBeVisible();
	await expect(day(page, 'Saturday 19 December: Easy run, 1 h, planned')).toBeVisible();
	await expect(day(page, 'Sunday 20 December: Winter fondo')).toBeVisible();

	// The week column: a week over counts its done, the current week what is planned,
	// and a week with nothing in it has no number.
	await expect(page.locator('.tot b')).toHaveText(['', '30 min', '3 h 15', '', '']);
	// On desktop the bars carry their time; the missed and held bars are dashed outlines.
	await expect(day(page, 'Monday 14 December: Easy ride, 55 min, done')).toContainText('55');
	await expect(day(page, 'Tuesday 15 December: Easy ride, 45 min, not done')).toContainText('45');

	if (process.env.CALENDAR_SHOTS)
		await page.screenshot({ path: `${process.env.CALENDAR_SHOTS}/month.png`, fullPage: true });
});

test('choosing a day shows its card, and the flag goes to the goal day', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);

	await day(page, 'Friday 18 December: Hard ride, 45 min, held back').click();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-18$/);
	const card = page.getByRole('region', { name: /Friday,? 18 December 2026/ });
	await expect(card).toContainText('Fri 18 Dec');
	await expect(card).toContainText('Hard ride');
	await expect(card).toContainText('45 min');
	await expect(card).toContainText('Held back by your coach');
	await expect(day(page, 'Friday 18 December: Hard ride, 45 min, held back')).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(day(page, 'Wednesday 16 December: Easy ride, 30 min, planned')).toHaveAttribute(
		'aria-pressed',
		'false'
	);

	// The flag button goes to the goal day, whose card names the goal and the days left.
	await page.getByRole('button', { name: '4 days' }).click();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-20$/);
	const goal = page.getByRole('region', { name: /Sunday,? 20 December 2026/ });
	await expect(goal).toContainText('Sun 20 Dec');
	await expect(goal).toContainText('Winter fondo');
	await expect(goal).toContainText('4 days');
});

test('arrows, Today and the addresses keep the month and the chosen day', async ({ page }) => {
	await openSeeded(page);

	// Arrows change the month and keep the chosen day; a month in another year names the year.
	await page.getByRole('button', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { name: 'January 2027', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?month=2027-01$/);
	await page.getByRole('button', { name: 'Today' }).click();
	await expect(page.getByRole('heading', { name: 'December', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-16$/);

	// ?month= opens that month with today still chosen; the address says so.
	await page.goto('/calendar?month=2027-03');
	await expect(page.getByRole('heading', { name: 'March 2027', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?month=2027-03$/);

	// ?day= opens that day and its month; a legacy ?week= link opens its Monday as a day.
	await page.goto('/calendar?day=2026-12-18');
	await expect(day(page, 'Friday 18 December: Hard ride, 45 min, held back')).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.goto('/calendar?week=2026-12-14');
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-14$/);
	await expect(day(page, 'Monday 14 December: Easy ride, 55 min, done')).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// Anything invalid opens as without it.
	await page.goto('/calendar?day=nonsense');
	await expect(page.getByRole('heading', { name: 'December', level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-16$/);
});

test('the keyboard moves one tab stop, and Enter chooses', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);

	const stop = page.locator('button[tabindex="0"]');
	await expect(stop).toHaveAccessibleName('Wednesday 16 December: Easy ride, 30 min, planned');
	await stop.focus();
	await page.keyboard.press('ArrowRight');
	// Arrows move the focus without choosing.
	await expect(page.locator('button[tabindex="0"]')).toHaveAccessibleName(
		'Thursday 17 December: Ride, 40 min, done'
	);
	await expect(day(page, 'Wednesday 16 December: Easy ride, 30 min, planned')).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-17$/);
	const card = page.getByRole('region', { name: /Thursday,? 17 December 2026/ });
	await expect(card).toContainText('Tomorrow');
	await expect(card).toContainText('40 min');

	// Page Down leaves the month and shows the next one, focus following.
	await page.keyboard.press('PageDown');
	await expect(page.getByRole('heading', { name: 'January 2027', level: 1 })).toBeVisible();
	await expect(page.locator('button[tabindex="0"]')).toBeFocused();
	await expect(page.locator('button[tabindex="0"]')).toHaveAccessibleName(/17 January/);
});

// Unlink arrives with phase 4 (changing the plan); the case stays, skipped until then.
test.skip('a session the coach paired by day can be unlinked and reopens', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);
	await day(page, 'Monday 14 December: Easy ride, 55 min, done').click();
	const card = page.getByRole('region', { name: /Monday,? 14 December 2026/ });
	await expect(card).toContainText('Easy ride');
	await card.getByRole('button', { name: 'Unlink' }).click();
	// The ride stays on its day; only the pairing is undone, and stays undone after a reload.
	await expect(card.getByRole('button', { name: 'Unlink' })).toHaveCount(0);
	await page.reload();
	await expect(
		page.getByRole('region', { name: /Monday,? 14 December 2026/ })
	).not.toContainText('Unlink');
});
