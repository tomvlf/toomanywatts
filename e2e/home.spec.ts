// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import type { Plan, PlannedSession } from '../src/lib/contexts/coaching/domain/model';
import {
	SEASON,
	SEASON_RECORDINGS,
	installCoachClock,
	seedCoachSeason
} from './fixtures/coach-season';
import { finishRide, saveRide } from './ride';

/** Home, "Tiles": proposals/home-tiles/README.md, on the season of e2e/fixtures/coach-season.ts. */
test.use({ timezoneId: 'UTC' });

type Season = Parameters<typeof seedCoachSeason>[1];

/** Seed a season and open Home on `day`, by default the Thursday with a hard ride of 1 h 15. */
async function home(page: Page, day = '2027-02-04', season?: Season) {
	await installCoachClock(page, day);
	await seedCoachSeason(page, season);
	await page.goto('/');
	await expect(today(page).getByRole('heading', { level: 2 })).toBeVisible({ timeout: 20_000 });
}
const today = (page: Page) => page.getByRole('region', { name: 'Today' });
const week = (page: Page) => page.getByRole('group', { name: 'This week' });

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
	await expect(today(page).getByRole('heading', { name: 'Hard ride' })).toBeVisible();
	await expect(today(page)).toContainText('1 h 15, Sweet spot 2 × 20 min');
	await expect(page.getByRole('link', { name: 'Gran fondo 73 days' })).toHaveAttribute(
		'href',
		'/coach'
	);
	await expect(page.getByRole('link', { name: /^Last ride: Tuesday/ })).toHaveAttribute(
		'href',
		'/activity/recording-2027-02-02'
	);
	await today(page).getByRole('button', { name: 'Start' }).click();
	await expect(page).toHaveURL(/\/player$/);
	const upNext = page.getByRole('button', { name: /Sweet spot 2 × 20 min/ });
	await expect(upNext).toBeVisible({ timeout: 20_000 });
	// The cockpit checks the session against the coach once more before it starts.
	await upNext.click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText("no longer today's recommendation")).toHaveCount(0);
});

test('Change opens the Library on the effort and length of today', async ({ page }) => {
	await home(page);
	await today(page).getByRole('button', { name: 'Change' }).click();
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
	await today(page).getByRole('button', { name: 'Start' }).click();
	await page.getByRole('button', { name: /Sweet spot 2 × 20 min/ }).click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(2500);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
	await expect(today(page).getByRole('heading', { level: 2 })).toBeVisible();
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
	await expect(today(page).getByRole('button', { name: 'Start' })).toBeVisible();
});

test('a session the coach holds back has no Start', async ({ page }) => {
	const rule = { id: 'guardrail-soreness', explanation: 'Soreness 6 of 7.' };
	await home(page, '2027-02-04', {
		plan: change('2027-02-04', { status: 'withheld', appliedRules: [rule] })
	});
	await expect(today(page).getByRole('heading', { name: 'Not today' })).toBeVisible();
	await expect(today(page)).toContainText('You reported high soreness: keep today easy.');
	await expect(today(page).getByRole('button')).toHaveText(['Ride easy', 'Why']);
	await expect(week(page).getByRole('button', { name: /4 February, today/ })).toHaveAccessibleName(
		/held back, \d/
	);
});

test('a past day without a recording asks, and never says missed', async ({ page }) => {
	await home(page, '2027-02-05');
	const open = week(page).getByRole('button', { name: /^Thursday 4 February/ });
	await expect(open).toHaveAccessibleName('Thursday 4 February: hard ride, nothing recorded');
	await expect(open).toContainText('?');
	await expect(page.locator('main')).not.toContainText(/missed/i);

	await open.click();
	const sheet = page.getByRole('dialog', { name: 'Thursday' });
	await expect(sheet).toContainText('Nothing recorded');
	// A goal plan never marks a session missed, so it does not offer to.
	await expect(sheet.getByRole('button', { name: 'I missed it' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(open).toBeFocused();
	await open.click();
	await sheet.getByRole('button', { name: 'Import the ride' }).click();
	await expect(page).toHaveURL(/\/settings#import$/);
});

test('a tap on a free day opens the calendar on that day', async ({ page }) => {
	await home(page, '2027-02-04');
	await week(page)
		.getByRole('button', { name: /^Friday 5 February/ })
		.click();
	await expect(page).toHaveURL(/\/calendar\?day=2027-02-05/);
});

test('a plan that can mark a session missed opens the coach where that is said', async ({
	page
}) => {
	const legacy = { ...SEASON, planningMode: undefined, goalTemplateId: undefined } as Plan;
	await home(page, '2027-02-05', { plan: legacy });
	await week(page)
		.getByRole('button', { name: /^Thursday 4 February/ })
		.click();
	await page.getByRole('button', { name: 'I missed it' }).click();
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
	await expect(page.locator('main')).not.toContainText(/Free day|Your first ride|Got a goal/);
	await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeAttached();
	// The tiles that do not need the plan still work.
	await expect(page.getByRole('link', { name: /Form/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /^Last ride/ })).toBeVisible();
});

test('draws the last route on its own land and asks nothing of another site', async ({ page }) => {
	const outside: string[] = [];
	page.on('request', (request) => {
		const { protocol, hostname } = new URL(request.url());
		if (/^(http|ws)/.test(protocol) && hostname !== 'localhost') outside.push(request.url());
	});
	const last = 'recording-2027-02-02';
	const samples = Array.from({ length: 300 }, (_, i) => ({
		at: i * 4000,
		power: 180,
		hr: 135,
		cadence: 85,
		speedMps: 8,
		grade: null
	}));
	const points = samples.map(({ at }, i) => {
		const turn = (i / samples.length) * Math.PI * 2;
		return {
			lat: 50.4 + 0.03 * Math.sin(turn),
			lng: 5.8 + 0.05 * Math.cos(turn),
			at,
			elevation: 250 + 120 * Math.sin(turn * 2),
			accuracy: 5,
			speedMps: 8,
			paused: false,
			grade: null
		};
	});
	await page.setViewportSize({ width: 390, height: 844 });
	await home(page, '2027-02-04', {
		recordings: SEASON_RECORDINGS.map((recording) =>
			recording.id === last ? { ...recording, trackId: 'track' } : recording
		),
		rows: {
			'analysis.samples': [{ id: last, samples }],
			'outdoor.tracks': [{ id: 'track', sport: 'ride', points }]
		}
	});
	await expect(page.locator('[data-route=land]')).toBeVisible({ timeout: 20_000 });
	expect(outside).toEqual([]);
	// One screen on a usual phone: nothing to scroll, in either direction.
	expect(
		await page.locator('.home').evaluate((tiles) => tiles.scrollWidth - tiles.clientWidth)
	).toBe(0);
});

test('Start opens the cockpit on a run', async ({ page }) => {
	await installCoachClock(page, '2027-02-04');
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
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
	await today(page).getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.getByRole('radio', { name: 'Run' })).toBeChecked();
});
