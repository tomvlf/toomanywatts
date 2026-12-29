// SPDX-License-Identifier: Apache-2.0
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { finishRide } from './ride';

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

test('the empty calendar fits a small phone', async ({ page }) => {
	for (const width of [390, 360, 320]) {
		await page.setViewportSize({ width, height: 740 });
		await page.goto('/calendar');
		await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();
		for (const link of await page.locator('.empty .go').all()) {
			const box = (await link.boundingBox())!;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width);
		}
	}
});

test('the chosen day keeps its actions on the first screen of a small phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await openSeeded(page);
	// The dev server cannot register its service worker (self-signed certificate); the banner
	// that reports it takes room no installed app gives it, so hide it for the measurement.
	await page.waitForTimeout(600);
	await page.addStyleTag({ content: 'main > .shell-notices > p { display: none !important; }' });
	const main = page.locator('main');
	// The page itself never scrolls: a short window shrinks the day card, whose middle
	// scrolls by itself while its actions stay pinned under it.
	expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
	const room = (await main.boundingBox())!;
	// The month grid stays whole on the same screen.
	const grid = (await page.locator('.grid').boundingBox())!;
	expect(grid.y + grid.height).toBeLessThanOrEqual(room.y + room.height);
	// The chosen day's actions stand fully inside the room above the tab bar.
	const acts = (await page.locator('.card .acts').boundingBox())!;
	expect(acts.y).toBeGreaterThanOrEqual(room.y);
	expect(acts.y + acts.height).toBeLessThanOrEqual(room.y + room.height);
});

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
test('a done workout opens its ride, which leads to the workout and back to its week', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);
	// The seeded sessions name no workout of the library; this one has to lead somewhere.
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('coaching.plan', 'readwrite');
		const plans = tx.objectStore('coaching.plan');
		const read = plans.get('cal-plan');
		read.onsuccess = () => {
			for (const session of read.result.weeks[0].sessions)
				if (session.completedBy?.recordingId === 'cal-ride')
					session.workoutId = 'library:sweet_spot_3x12min-3min_90pct_60min';
			plans.put(read.result);
		};
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await day(page, 'Monday 14 December: Easy ride, 55 min, done').click();
	await page
		.getByRole('region', { name: /Monday,? 14 December 2026/ })
		.getByRole('link', { name: 'Easy ride' })
		.click();
	await expect(page).toHaveURL(/\/activity\/cal-ride$/);
	const belongs = page.getByRole('list', { name: 'Belongs to' });
	await expect(belongs.getByRole('link', { name: /^Planned: / })).toHaveAttribute(
		'href',
		/\/workout\//
	);
	await belongs.getByRole('link', { name: /^This week .+ of / }).click();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-14$/);
	await expect(page.getByRole('region', { name: /Monday,? 14 December 2026/ })).toBeVisible();
});

test('a session the coach paired by day can be unlinked and reopens', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openSeeded(page);
	await day(page, 'Monday 14 December: Easy ride, 55 min, done').click();
	const card = page.getByRole('region', { name: /Monday,? 14 December 2026/ });
	await expect(card).toContainText('Easy ride');
	await card.getByRole('button', { name: /Unlink/ }).click();
	// The ride stays on its day; only the pairing is undone, and stays undone after a reload.
	await expect(card.getByRole('button', { name: /Unlink/ })).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('region', { name: /Monday,? 14 December 2026/ })).not.toContainText(
		'Unlink'
	);
});

/** A plan with room to change it: hard rides to warn about, a free day, a second week. */
async function seedChanges(page: Page) {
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
			intens: string,
			workoutId: string,
			extra: Record<string, unknown> = {}
		) => ({
			id,
			date,
			status,
			phase: 'base',
			workoutId,
			minutes,
			intensity: intens,
			estimatedTss: null,
			appliedRules: [],
			...extra
		});
		const week = (id: string, startDate: string, endDate: string, sessions: unknown[]) => ({
			id,
			startDate,
			endDate,
			phase: 'base',
			targetMinutes: 240,
			scheduledMinutes: 240,
			targetTss: null,
			scheduledTss: null,
			rampRate: 0,
			sessions,
			appliedRules: []
		});
		tx.objectStore('coaching.plan').put({
			id: 'cal-plan',
			goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-24', priority: 'A' },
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
				week('cal-week-1', '2026-12-14', '2026-12-20', [
					session(
						'mon',
						'2026-12-14',
						'completed',
						60,
						'easy',
						'library:endurance_steady_57pct_55min',
						{
							completedBy: { recordingId: 'cal-ride', match: 'same-day' }
						}
					),
					session(
						'wed',
						'2026-12-16',
						'planned',
						30,
						'easy',
						'library:endurance_steady_59pct_28min'
					),
					session(
						'thu',
						'2026-12-17',
						'planned',
						45,
						'hard',
						'library:ftp_test_2x10min-10min_95pct_43min'
					),
					session(
						'sat',
						'2026-12-19',
						'planned',
						60,
						'hard',
						'library:anaerobic_2x30s_150pct_58min'
					)
				]),
				week('cal-week-2', '2026-12-21', '2026-12-27', [
					session(
						'tue2',
						'2026-12-22',
						'planned',
						40,
						'easy',
						'library:endurance_steady_59pct_38min'
					),
					// A day with much on it: its card makes the page scroll on a small phone.
					session(
						'fri2a',
						'2026-12-25',
						'planned',
						30,
						'easy',
						'library:endurance_steady_59pct_28min'
					),
					session(
						'fri2b',
						'2026-12-25',
						'planned',
						45,
						'hard',
						'library:ftp_test_2x10min-10min_95pct_43min'
					),
					session(
						'fri2c',
						'2026-12-25',
						'planned',
						60,
						'easy',
						'library:endurance_steady_57pct_55min'
					)
				])
			],
			workoutIds: [
				'library:anaerobic_2x30s_150pct_58min',
				'library:endurance_steady_57pct_55min',
				'library:endurance_steady_59pct_28min',
				'library:endurance_steady_59pct_38min',
				'library:ftp_test_2x10min-10min_95pct_43min'
			],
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
		tx.objectStore('analysis.recordings').put({
			id: 'cal-ride',
			sport: 'ride',
			loadMethod: 'powerTSS',
			recordedAt: Date.UTC(2026, 11, 14, 10),
			durationMinutes: 55,
			tss: 48,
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

/** Open the calendar on the changing plan: this month, today chosen. */
async function openChanges(page: Page) {
	await page.addInitScript((now) => {
		Date.now = () => now;
	}, NOW);
	await page.goto('/calendar');
	await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();
	await seedChanges(page);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'December', level: 1 })).toBeVisible();
}

const card = (page: Page, name: RegExp) => page.getByRole('region', { name });
const toast = (page: Page, text: string | RegExp) =>
	page.getByRole('status').filter({ hasText: text });

/** Drag a bar onto a day button with the mouse. */
async function dragTo(page: Page, from: Locator, to: Locator) {
	const a = await from.boundingBox();
	const b = await to.boundingBox();
	if (!a || !b) throw new Error('drag: a box is missing');
	await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
	await page.mouse.down();
	await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 3 });
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
	await page.mouse.up();
}

/** A glide transition owns the input while it runs; wait for it before the next drag. */
const settled = (page: Page) => expect(page.locator('html.cal-glide')).toHaveCount(0);

const bar = (page: Page, name: string) => day(page, name).locator('.bar').first();

test('a planned workout moves with the sheet, swaps, and undoes', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openChanges(page);

	// Today's card offers Move and Skip next to Start.
	const today = card(page, /Wednesday,? 16 December 2026/);
	await today.getByRole('button', { name: 'Move easy ride' }).click();
	const sheet = page.getByRole('dialog', { name: 'Move easy ride' });
	await expect(sheet).toBeVisible();
	// The days say what they hold; Saturday's planned hard ride would swap.
	await expect(sheet.locator('ul.rows')).toContainText('Swap with hard ride');
	await expect(sheet.locator('ul.rows')).toContainText('Free');
	await expect(sheet.locator('ul.rows')).toContainText('Best');
	// The goal day is never offered.
	await expect(sheet.locator('ul.rows')).not.toContainText('Thu 24 Dec');

	// Swap with Thursday's hard ride.
	await sheet.locator('ul.rows li button', { hasText: 'Tomorrow' }).click();
	await expect(toast(page, 'Swapped with hard ride')).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-17$/);
	// The chosen day follows the workout; both days name where they came from.
	const thursday = card(page, /Thursday,? 17 December 2026/);
	await expect(thursday).toContainText('Easy ride');
	await expect(thursday).toContainText('Moved from Wed 16 Dec');
	await expect(day(page, 'Wednesday 16 December: Hard ride, 45 min, planned')).toBeVisible();
	await expect(thursday.getByRole('button', { name: 'Move easy ride' })).toBeVisible();

	// Undo takes the swap back.
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Undone')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-16$/);
	await expect(day(page, 'Wednesday 16 December: Easy ride, 30 min, planned')).toBeVisible();
	await expect(day(page, 'Thursday 17 December: Hard ride, 45 min, planned')).toBeVisible();
});

test('a move past a coach rule says which one, and is still allowed', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openChanges(page);

	// Thursday's hard ride moved to Friday would touch Saturday's hard ride.
	await day(page, 'Thursday 17 December: Hard ride, 45 min, planned').click();
	const thursday = card(page, /Thursday,? 17 December 2026/);
	await thursday.getByRole('button', { name: 'Move hard ride' }).click();
	const sheet = page.getByRole('dialog', { name: 'Move hard ride' });
	const friday = sheet.locator('ul.rows li button', { hasText: 'Fri 18 Dec' });
	await expect(friday).toContainText('Two hard days in a row');
	await friday.click();
	await expect(toast(page, 'Moved to Friday. Two hard days in a row')).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-18$/);
	await expect(day(page, 'Friday 18 December: Hard ride, 45 min, planned')).toBeVisible();
	// The old day is empty now.
	await expect(day(page, 'Thursday 17 December: rest')).toBeVisible();
});

test('a planned workout skips and comes back', async ({ page }) => {
	await openChanges(page);
	const today = card(page, /Wednesday,? 16 December 2026/);
	await today.getByRole('button', { name: 'Skip easy ride' }).click();
	await expect(toast(page, 'Easy ride skipped')).toBeVisible();
	await expect(today).toContainText('Skipped');
	await expect(day(page, 'Wednesday 16 December: Easy ride, 30 min, skipped')).toBeVisible();

	await today.getByRole('button', { name: /Put back/ }).click();
	await expect(toast(page, 'Easy ride is back')).toBeVisible();
	await expect(day(page, 'Wednesday 16 December: Easy ride, 30 min, planned')).toBeVisible();
});

test('a free day adds a workout, and an added workout removes', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openChanges(page);

	// Friday the 18th is free and inside the plan.
	await day(page, 'Friday 18 December: rest').click();
	const friday = card(page, /Friday,? 18 December 2026/);
	await expect(friday).toContainText('Rest');
	await friday.getByRole('button', { name: 'Add', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Add to Friday' });
	await expect(sheet).toBeVisible();
	const rows = sheet.locator('ul.rows li button');
	await expect(rows.first()).toBeVisible();
	// The row reads "<time>" over "<kind>"; the card names the kind it added.
	const label = (await rows.first().innerText()).split('\n').at(-1)!;
	await rows.first().click();
	await expect(toast(page, / added/)).toBeVisible();
	// The added workout stands on the day with Move and Remove, not Skip.
	await expect(friday).toContainText(label);
	const added = friday.locator('.item').last();
	await expect(added.getByRole('button', { name: /^Move / })).toBeVisible();
	await expect(added.getByRole('button', { name: /^Remove / })).toBeVisible();
	await expect(added.getByRole('button', { name: /^Skip / })).toHaveCount(0);

	await added.getByRole('button', { name: /^Remove / }).click();
	await expect(toast(page, / removed/)).toBeVisible();
	await expect(friday).toContainText('Rest');
	await expect(friday.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
});

test('dragging with a mouse moves and swaps, and bad drops change nothing', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await openChanges(page);

	// Drag today's bar to the free Friday.
	await dragTo(
		page,
		bar(page, 'Wednesday 16 December: Easy ride, 30 min, planned'),
		day(page, 'Friday 18 December: rest')
	);
	await expect(toast(page, 'Moved to Friday')).toBeVisible();
	await expect(page).toHaveURL(/\/calendar\?day=2026-12-18$/);
	await expect(day(page, 'Friday 18 December: Easy ride, 30 min, planned')).toBeVisible();
	await expect(day(page, 'Wednesday 16 December: rest')).toBeVisible();
	await settled(page);

	// Drag Thursday's hard bar onto Saturday's planned hard ride: a swap.
	await dragTo(
		page,
		bar(page, 'Thursday 17 December: Hard ride, 45 min, planned'),
		day(page, 'Saturday 19 December: Hard ride, 1 h, planned')
	);
	await expect(toast(page, 'Swapped with hard ride')).toBeVisible();
	await expect(day(page, 'Thursday 17 December: Hard ride, 1 h, planned')).toBeVisible();
	await expect(day(page, 'Saturday 19 December: Hard ride, 45 min, planned')).toBeVisible();
	await settled(page);

	// A drop on the past, on the goal day and beside the grid changes nothing.
	const before = page.url();
	await dragTo(
		page,
		bar(page, 'Thursday 17 December: Hard ride, 1 h, planned'),
		day(page, 'Tuesday 15 December: rest')
	);
	await dragTo(
		page,
		bar(page, 'Thursday 17 December: Hard ride, 1 h, planned'),
		day(page, 'Thursday 24 December: Winter fondo')
	);
	await dragTo(
		page,
		bar(page, 'Thursday 17 December: Hard ride, 1 h, planned'),
		page.getByRole('heading', { name: 'December', level: 1 })
	);
	await expect(page).toHaveURL(before);
	await expect(day(page, 'Thursday 17 December: Hard ride, 1 h, planned')).toBeVisible();
	await expect(day(page, 'Friday 18 December: Easy ride, 30 min, planned')).toBeVisible();

	// Escape cancels a live drag.
	const source = await bar(page, 'Thursday 17 December: Hard ride, 1 h, planned').boundingBox();
	const target = await day(page, 'Friday 18 December: Easy ride, 30 min, planned').boundingBox();
	if (!source || !target) throw new Error('escape: a box is missing');
	await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
	await page.mouse.down();
	await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(page).toHaveURL(before);
	await expect(day(page, 'Thursday 17 December: Hard ride, 1 h, planned')).toBeVisible();
});

test.describe('a finger on a bar', () => {
	test.use({ hasTouch: true });

	const touch = async (
		cdp: Awaited<ReturnType<BrowserContext['newCDPSession']>>,
		type: 'touchStart' | 'touchMove' | 'touchEnd',
		x: number,
		y: number
	) => {
		await cdp.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
		});
	};

	test('holds to drag, and a swipe that starts on a bar still scrolls', async ({
		page,
		browserName
	}) => {
		test.skip(browserName !== 'chromium', 'CDP touch events need Chromium');
		await page.setViewportSize({ width: 360, height: 640 });
		await openChanges(page);
		const cdp = await page.context().newCDPSession(page);

		// A hold of 260 ms begins the drag; the drop moves the workout.
		const source = await bar(
			page,
			'Wednesday 16 December: Easy ride, 30 min, planned'
		).boundingBox();
		const target = await day(page, 'Friday 18 December: rest').boundingBox();
		if (!source || !target) throw new Error('touch: a box is missing');
		const from = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
		const to = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
		await touch(cdp, 'touchStart', from.x, from.y);
		await page.waitForTimeout(350);
		await touch(cdp, 'touchMove', to.x, to.y);
		await touch(cdp, 'touchEnd', to.x, to.y);
		await expect(toast(page, 'Moved to Friday')).toBeVisible();
		await expect(day(page, 'Friday 18 December: Easy ride, 30 min, planned')).toBeVisible();
		await settled(page);

		// A day with much on it makes the page scroll on a small phone; main is the scroller.
		await page.getByRole('button', { name: /^Friday 25 December:/ }).click();
		await expect(page).toHaveURL(/\/calendar\?day=2026-12-25$/);
		expect(
			await page.evaluate(() => {
				const main = document.getElementById('main-content')!;
				return main.scrollHeight > main.clientHeight;
			})
		).toBe(true);

		// A finger that moves before the hold scrolls instead of dragging.
		await page.evaluate(() => {
			document.getElementById('main-content')!.scrollTop = 0;
		});
		const bar2 = await bar(page, 'Thursday 17 December: Hard ride, 45 min, planned').boundingBox();
		if (!bar2) throw new Error('swipe: no bar box');
		const start = { x: bar2.x + bar2.width / 2, y: bar2.y + bar2.height / 2 };
		await touch(cdp, 'touchStart', start.x, start.y);
		// Move early and far, inside the 260 ms hold: the drag never begins, the page scrolls.
		for (let step = 1; step <= 4; step++) {
			await touch(cdp, 'touchMove', start.x, start.y - step * 40);
			await page.waitForTimeout(20);
		}
		await touch(cdp, 'touchEnd', start.x, start.y - 160);
		await expect
			.poll(() => page.evaluate(() => document.getElementById('main-content')!.scrollTop))
			.toBeGreaterThan(0);
		await expect(page).toHaveURL(/\/calendar\?day=2026-12-25$/);
		await expect(day(page, 'Thursday 17 December: Hard ride, 45 min, planned')).toBeVisible();
	});
});

test('a moved workout survives the coach recalculating and a reload', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date(NOW));
	await page.goto('/calendar');
	await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();
	await seedChanges(page);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'December', level: 1 })).toBeVisible();

	// Move Tuesday's ride to the free Wednesday, then save a ride so the coach recalculates.
	await day(page, 'Tuesday 22 December: Easy ride, 40 min, planned').click();
	const tuesday = card(page, /Tuesday,? 22 December 2026/);
	await tuesday.getByRole('button', { name: 'Move easy ride' }).click();
	await page
		.getByRole('dialog', { name: 'Move easy ride' })
		.locator('ul.rows li button', { hasText: 'Wed 23 Dec' })
		.click();
	await expect(toast(page, 'Moved to Wednesday')).toBeVisible();

	// Today's Start still offers the coach's session; ride it and save.
	await day(page, 'Wednesday 16 December: Easy ride, 30 min, planned').click();
	await card(page, /Wednesday,? 16 December 2026/)
		.getByRole('button', { name: 'Start' })
		.click();
	await expect(page).toHaveURL(/\/player$/);
	await page
		.getByRole('button', { name: /^Start (?!free |outside)/i })
		.first()
		.click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	// The recorder captures its start on the first tick; move the clock only after it.
	await page.clock.setFixedTime(new Date(NOW + 60_000));
	await finishRide(page);
	await page.getByRole('button', { name: 'Save ride' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	// The coach writes after the save: the plan's revision grows past our change.
	await expect
		.poll(
			() =>
				page.evaluate(async () => {
					const db = await new Promise<IDBDatabase>((resolve, reject) => {
						const request = indexedDB.open('tmw');
						request.onsuccess = () => resolve(request.result);
						request.onerror = () => reject(request.error);
					});
					const tx = db.transaction('coaching.plan', 'readonly');
					const plan = await new Promise<{ revision: number }>((resolve, reject) => {
						const request = tx.objectStore('coaching.plan').get('cal-plan');
						request.onsuccess = () => resolve(request.result);
						request.onerror = () => reject(request.error);
					});
					db.close();
					return plan.revision;
				}),
			{ timeout: 15_000 }
		)
		.toBeGreaterThan(2);

	// Reload: the workout is where it was put, and its old day is empty.
	await page.goto('/calendar?day=2026-12-23');
	await page.reload();
	await expect(day(page, 'Wednesday 23 December: Easy ride, 40 min, planned')).toBeVisible();
	await expect(day(page, 'Tuesday 22 December: rest')).toBeVisible();
	const wednesday = card(page, /Wednesday,? 23 December 2026/);
	await expect(wednesday).toContainText('Moved from Tue 22 Dec');
});
