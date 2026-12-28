// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import type { Plan, PlannedSession } from '../src/lib/contexts/coaching/domain/model';
import { SEASON, installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import { finishRide, saveRide } from './ride';

/**
 * Home, "Your rider": proposals/your-rider-in-the-whole-app/README.md, step 1, on the season of
 * e2e/fixtures/coach-season.ts. Its clock says noon.
 */
test.use({ timezoneId: 'UTC' });

type Season = Parameters<typeof seedCoachSeason>[1];

/** The picture with the words on it. */
const today = (page: Page) => page.getByRole('region', { name: 'Today' });
/** The large words. */
const title = (page: Page, name: string) => today(page).getByRole('heading', { level: 1, name });
/** The seven days. */
const week = (page: Page) => page.getByRole('group', { name: 'This week' });
/** One of the seven days, by the start of its date. */
const day = (page: Page, name: string) => week(page).getByRole('button', { name });
/** A button on the page. */
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Seed a season and open Home on `day`, by default the Thursday with a hard ride of 1 h 15. */
async function home(page: Page, date = '2027-02-04', season?: Season) {
	await installCoachClock(page, date);
	await seedCoachSeason(page, season);
	await page.goto('/');
	await expect(today(page).getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
}

/** The season with one session changed. */
const change = (date: string, patch: Partial<PlannedSession>): Plan => ({
	...SEASON,
	weeks: SEASON.weeks.map((item) => ({
		...item,
		sessions: item.sessions.map((session) =>
			session.date === date ? { ...session, ...patch } : session
		)
	}))
});

test('says what today asks and Start opens that session in the cockpit', async ({ page }) => {
	await home(page);
	await expect(title(page, 'Hard ride')).toBeVisible();
	await expect(today(page)).toContainText('1 h 15, done at 13:15');
	await expect(today(page)).toContainText('Sweet spot 2 × 20 min');
	await expect(today(page).getByRole('link', { name: 'Gran fondo 73 days' })).toHaveAttribute(
		'href',
		'/coach'
	);
	await expect(today(page).getByRole('link', { name: /^Form: \w/ })).toHaveAttribute(
		'href',
		'/time-machine#bottles'
	);
	await expect(page.getByRole('link', { name: /^Last ride Tuesday/ })).toHaveAttribute(
		'href',
		'/activity/recording-2027-02-02'
	);
	await button(page, 'Start').click();
	await expect(page).toHaveURL(/\/player$/);
	const upNext = page.getByRole('button', { name: /Sweet spot 2 × 20 min/ });
	await expect(upNext).toBeVisible({ timeout: 20_000 });
	// The cockpit checks the session against the coach once more before it starts.
	await upNext.click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText("no longer today's recommendation")).toHaveCount(0);
});

test('draws the hills of the real workout, with one name on each', async ({ page }) => {
	await home(page);
	await expect(today(page).locator('.peak')).toHaveText([/^20 min/, /^20 min/]);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	// An easy or long day has nothing to count.
	await expect(today(page).locator('.peak')).toHaveCount(0);
});

test('Change opens the Library on the effort and length of today', async ({ page }) => {
	await home(page);
	await button(page, 'Change').click();
	await expect(page).toHaveURL(/\/library$/);
	await expect(page.getByRole('slider', { name: 'How long' })).toHaveValue('75');
	await expect(
		page.getByRole('group', { name: 'How hard' }).getByRole('button', { name: 'Hard' })
	).toHaveAttribute('aria-pressed', 'true');
	// Today is a sweet spot ride: the first answer is one of the same kind.
	await expect(
		page.getByRole('region', { name: 'Workouts' }).getByRole('link').first()
	).toHaveAccessibleName(/, Sweet spot, /);
});

test('Back after saving the planned ride returns to Home', async ({ page }) => {
	await home(page);
	// The season's clock stands still; a ride needs seconds.
	await page.evaluate(() => {
		const [day, from] = [Date.now(), performance.now()];
		Date.now = () => day + Math.round(performance.now() - from);
	});
	await button(page, 'Start').click();
	await page.getByRole('button', { name: /Sweet spot 2 × 20 min/ }).click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(2500);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
	await expect(today(page).getByRole('heading', { level: 1 })).toBeVisible();
});

test('a new day is checked on Home, without a visit to Coach', async ({ page }) => {
	const checkIn = { sleep: 2, fatigue: 2, stress: 2, soreness: 6 };
	// Coach was last open the day before.
	await installCoachClock(page, '2027-02-03');
	await seedCoachSeason(page, {
		rows: {
			'analysis.wellness': [
				{ id: '2027-02-04', at: Date.parse('2027-02-04T08:00:00Z'), ...checkIn }
			]
		}
	});
	await expect(page.getByRole('heading', { name: 'Gran fondo' })).toBeVisible({ timeout: 20_000 });
	await installCoachClock(page, '2027-02-04');
	await page.goto('/');
	await expect(today(page)).toContainText('Soreness 6 of 7: keep today easy.', { timeout: 20_000 });
	await expect(button(page, 'Start')).toBeVisible();
});

test('a session the coach holds back has no Start', async ({ page }) => {
	const rule = { id: 'guardrail-soreness', explanation: 'Soreness 6 of 7.' };
	await home(page, '2027-02-04', {
		plan: change('2027-02-04', { status: 'withheld', appliedRules: [rule] })
	});
	await expect(title(page, 'Not today')).toBeVisible();
	await expect(today(page)).toContainText('You reported high soreness: keep today easy.');
	await expect(button(page, 'Ride easy')).toBeVisible();
	await expect(button(page, 'Why')).toBeVisible();
	await expect(button(page, 'Start')).toHaveCount(0);
	await expect(day(page, 'Thursday 4 February, today')).toHaveAccessibleName(/held back, \d/);
});

test('another day trades places with today, and Undo takes it back', async ({ page }) => {
	await home(page);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	await expect(today(page)).toContainText('Saturday, 1 h 24');
	// Only a day that the coach's rules let trade places offers it; Sunday does not.
	await button(page, 'Swap with today').click();

	await expect(page.getByRole('status').filter({ hasText: 'Swapped' })).toBeVisible();
	await expect(title(page, 'Easy ride')).toBeVisible();
	await expect(today(page)).toContainText('done at 13:24');
	await expect(day(page, 'Saturday 6 February')).toHaveAccessibleName(/hard ride, 1:15/);

	await button(page, 'Undo').click();
	await expect(page.getByRole('status').filter({ hasText: 'Undone' })).toBeVisible();
	await expect(title(page, 'Hard ride')).toBeVisible();
	await expect(day(page, 'Saturday 6 February')).toHaveAccessibleName(/easy ride, 1:24/);
});

test('Today, the arrow keys and a swipe move the day', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await home(page);
	await day(page, 'Tuesday 2 February').click();
	await expect(today(page)).toContainText('Tuesday, 1 h');
	await expect(button(page, 'See the ride')).toBeVisible();
	await button(page, 'Today').click();
	await expect(title(page, 'Hard ride')).toBeVisible();

	await day(page, 'Thursday 4 February').focus();
	await page.keyboard.press('ArrowRight');
	await expect(title(page, 'Rest day')).toBeVisible();
	await expect(day(page, 'Friday 5 February')).toBeFocused();

	await page.mouse.move(300, 250);
	await page.mouse.down();
	await page.mouse.move(120, 255);
	await page.mouse.up();
	await expect(title(page, 'Easy ride')).toBeVisible();
	// One screen on a usual phone: nothing to scroll sideways.
	expect(await page.locator('.home').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('fits one phone screen without scrolling', async ({ page }) => {
	for (const vp of [
		{ width: 360, height: 640 },
		{ width: 390, height: 844 }
	]) {
		await page.setViewportSize(vp);
		await home(page);
		// The page never scrolls vertically: a short window shrinks the picture instead.
		expect(await page.locator('.home').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
		// The main button stands fully inside the room above the tab bar, without scrolling.
		const main = await page.locator('main').boundingBox();
		const start = await button(page, 'Start').boundingBox();
		expect(main).not.toBeNull();
		expect(start).not.toBeNull();
		expect(start!.y).toBeGreaterThanOrEqual(main!.y);
		expect(start!.y + start!.height).toBeLessThanOrEqual(main!.y + main!.height);
		// The week and its days are on the same screen.
		const weekBox = await week(page).boundingBox();
		expect(weekBox!.y + weekBox!.height).toBeLessThanOrEqual(main!.y + main!.height);
	}
});

test('a past day without a recording asks, and never says missed', async ({ page }) => {
	await home(page, '2027-02-05');
	const open = day(page, 'Thursday 4 February');
	await expect(open).toHaveAccessibleName('Thursday 4 February: hard ride, nothing recorded');
	await expect(open).toContainText('?');
	await expect(page.locator('main')).not.toContainText(/missed/i);

	await open.click();
	await expect(today(page)).toContainText('Yesterday, nothing recorded');
	// A goal plan never marks a session missed, so it does not offer to.
	await expect(button(page, 'I missed it')).toHaveCount(0);
	await button(page, 'Import the ride').click();
	await expect(page).toHaveURL(/\/settings#import$/);
});

test('a free day offers the calendar on that day', async ({ page }) => {
	await home(page);
	await day(page, 'Friday 5 February').click();
	await expect(title(page, 'Rest day')).toBeVisible();
	await button(page, 'Add a workout').click();
	await expect(page).toHaveURL(/\/calendar\?day=2027-02-05/);
});

test('a plan that can mark a session missed opens the coach where that is said', async ({
	page
}) => {
	const legacy = { ...SEASON, planningMode: undefined, goalTemplateId: undefined } as Plan;
	await home(page, '2027-02-05', { plan: legacy });
	await day(page, 'Thursday 4 February').click();
	await button(page, 'I missed it').click();
	await expect(page).toHaveURL(/\/coach$/);
	await expect(page.getByRole('dialog', { name: 'Missed sessions' })).toBeVisible({
		timeout: 20_000
	});
});

test('an unreadable plan says so and is never a free day', async ({ page }) => {
	await installCoachClock(page);
	await seedCoachSeason(page, { plan: { ...SEASON, timeZone: 'Nowhere/Land' } });
	await page.goto('/');
	await expect(page.getByRole('alert').filter({ hasText: "Couldn't read your plan." })).toBeVisible(
		{ timeout: 20_000 }
	);
	await expect(page.locator('main')).not.toContainText(/Free day|Your first ride|Make a plan/);
	await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeAttached();
	// The row that does not need the plan still works.
	await expect(page.getByRole('link', { name: /^Last ride/ })).toBeVisible();
});

test('asks nothing of another site', async ({ page }) => {
	const outside: string[] = [];
	page.on('request', (request) => {
		const { protocol, hostname } = new URL(request.url());
		if (/^(http|ws)/.test(protocol) && hostname !== 'localhost') outside.push(request.url());
	});
	await home(page);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	expect(outside).toEqual([]);
});

test('Start opens the cockpit on a run', async ({ page }) => {
	await installCoachClock(page, '2027-02-04');
	await page.goto('/');
	await expect(title(page, 'Your first ride')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Goal Make a plan' })).toHaveAttribute(
		'href',
		'/coach'
	);
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		tx.objectStore('analysis.recordings').put({
			id: 'run',
			sport: 'run',
			recordedAt: Date.UTC(2027, 1, 3, 7),
			durationMinutes: 45
		});
		await new Promise((resolve) => (tx.oncomplete = resolve));
		db.close();
	});
	await page.reload();
	await expect(title(page, 'Free day')).toBeVisible();
	await button(page, 'Start').click();
	await expect(page.getByRole('radio', { name: 'Run' })).toBeChecked();
});
