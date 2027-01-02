// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Recording } from '../src/lib/contexts/analysis/domain/model';
import type { ThresholdEntry } from '../src/lib/contexts/analysis/domain/thresholds';
import { seedAthlete, TODAY } from './fixtures/athlete-year';
import { openSettings } from './settings-panel';

const DAY = 86_400_000;
const today = Date.parse(`${TODAY}T00:00:00Z`);

/** A synthetic swimmer with dated CSS, pace curves, fixed-distance bests and measured metres. */
function swimYear(): { recordings: Recording[]; thresholds: ThresholdEntry[] } {
	const recordings = Array.from({ length: 70 }, (_, back) => {
		const form = 1 + back / 500;
		const summary = {
			distanceM: 2000,
			movingSeconds: 2400,
			elevationGainM: null,
			avgSpeedKmh: 3,
			avgHr: null,
			avgPower: null,
			workKj: null,
			source: 'typed' as const
		};
		return {
			id: `swim-${back}`,
			sport: 'swim',
			recordedAt: today - back * DAY + 9 * 3_600_000,
			durationMinutes: 40,
			tss: 50,
			loadMethod: 'sTSS',
			summary,
			performance: {
				tss: 50,
				loadMethod: 'sTSS',
				summary,
				paceCurve: [
					{ seconds: 60, value: Math.round(1300 * form) },
					{ seconds: 300, value: Math.round(1280 * form) },
					{ seconds: 1200, value: Math.round(1250 * form) }
				],
				distanceEfforts: [
					{ metres: 100, seconds: Math.round(130 * form) },
					{ metres: 200, seconds: Math.round(250 * form) },
					{ metres: 400, seconds: Math.round(500 * form) },
					{ metres: 800, seconds: Math.round(1050 * form) },
					{ metres: 1500, seconds: Math.round(1900 * form) }
				]
			}
		} satisfies Recording;
	});
	const thresholds = [60, 5].map((back, index) => ({
		id: `swim-css-${back}`,
		sport: 'swim',
		effectiveFrom: today - back * DAY,
		ftp: null,
		paceSeconds: index === 0 ? 1300 : 1250,
		hr: null,
		enteredAt: 0
	}));
	return { recordings, thresholds };
}

/** Makes the athlete a swimmer: a threshold pace or one swim is enough to show swimming. */
async function seedSwimmer(page: Page, evidence: 'threshold' | 'swim' = 'threshold') {
	const { recordings, thresholds } = swimYear();
	await page.goto('/time-machine');
	// These words come after the first reading, so the app has made its database.
	await expect(page.getByText('Ride for a month, then meet yourself here')).toBeVisible();
	await seedAthlete(
		page,
		evidence === 'swim' ? { recordings: [recordings[69]] } : { thresholds: [thresholds[1]] }
	);
}

/** The typed swim that was saved on this device. */
const typedSwim = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const rows = await new Promise<Recording[]>((resolve, reject) => {
			const request = db
				.transaction('analysis.recordings', 'readonly')
				.objectStore('analysis.recordings')
				.getAll();
			request.onsuccess = () => resolve(request.result as Recording[]);
			request.onerror = () => reject(request.error);
		});
		db.close();
		return rows.find((row) => row.typed);
	});

async function openSwimYear(page: Page) {
	await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
	await page.goto('/time-machine');
	await expect(page.getByText('Ride for a month, then meet yourself here')).toBeVisible();
	await seedAthlete(page, swimYear());
	await page.reload();
	await page.getByRole('radio', { name: 'Swim', exact: true }).check({ force: true });
	await expect(page.getByRole('tab', { name: 'Numbers' })).toBeVisible();
}

test('somebody who never swims sees no swimming, a swimmer does', async ({ page }) => {
	await page.goto('/library');
	const sports = page.getByRole('group', { name: 'Sport' }).getByRole('button');
	await expect(sports).toHaveCount(2);
	await page.goto('/activities');
	await expect(page.getByText('Your first activity goes here')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Type a swim in' })).toHaveCount(0);

	await seedSwimmer(page);
	await page.goto('/library');
	await expect(sports).toHaveCount(3);
	await page.goto('/activities');
	await expect(page.getByRole('button', { name: 'Type a swim in' })).toBeVisible();
	await page.goto('/player');
	// A phone cannot record in the water, so Train never offers a swim.
	await expect(page.getByRole('radio', { name: 'Run', exact: true })).toBeAttached();
	await expect(page.getByRole('radio', { name: 'Swim', exact: true })).toHaveCount(0);
});

test('types a swim, keeps how hard it was and leaves an unknown load empty', async ({ page }) => {
	// A swimmer without a threshold pace, so no load can be worked out.
	await seedSwimmer(page, 'swim');
	await page.goto('/activities');
	await page.getByRole('button', { name: 'Type a swim in' }).click();
	const sheet = page.getByRole('dialog', { name: 'Your swim' });
	await expect(sheet.getByLabel('When')).not.toHaveValue('');
	// Nothing is filled in for the swimmer, and nothing is saved without it.
	await expect(sheet.getByRole('radio', { checked: true })).toHaveCount(0);
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('alert')).toContainText('Enter the distance');
	await sheet.getByLabel('Distance (m)').fill('1200');
	await sheet.getByLabel('Time (h:mm)').fill('0:36');
	await sheet.getByText('7', { exact: true }).click();
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect
		.poll(() => typedSwim(page))
		.toMatchObject({
			sport: 'swim',
			typed: true,
			sessionRpe: 7,
			tss: null,
			loadMethod: 'none',
			swim: { distanceM: 1200, durationSeconds: 2160 }
		});
	// Saving opens the swim itself.
	await expect(page).toHaveURL(/\/activity\/[^/]+$/);
	const main = page.locator('#main-content');
	await expect(main).toContainText('Typed in');
	await expect(main).toContainText('1,200 m');
	await expect(main).toContainText('3:00 /100\u00a0m');
});

test('lists the intervals of a pool swim with their pace and rest', async ({ page }) => {
	await openSettings(page, 'import');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'pool.fit',
		mimeType: 'application/octet-stream',
		buffer: await readFile('src/lib/formats/__fixtures__/pool-swim.fit')
	});
	await expect(page.getByText('1 imported').first()).toBeVisible();
	await page.goto('/activities');
	await page.getByRole('region', { name: 'Activities' }).getByRole('link').first().click();
	const list = page.getByRole('group', { name: 'Intervals' });
	// Two lengths of 100 m in 50 s each, half a minute of rest, then 100 m in 1:40.
	await expect(list.getByRole('button')).toHaveText([
		/200 m\s*0:30 rest\s*1:40\s*0:50\s*\/100\u00a0m/,
		/100 m\s*1:40\s*1:40\s*\/100\u00a0m/
	]);
	await list.getByRole('button').first().click();
	await expect(page.getByRole('group', { name: 'Readings' })).toContainText('200 m');
	await expect(page.locator('#main-content')).not.toContainText('/km');
});

test('swims from the Library, keeps your place in the pool offline and types it in', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.setViewportSize({ width: 390, height: 844 });
	await seedSwimmer(page);
	await page.goto('/library');
	await page.getByRole('button', { name: 'Swim', exact: true }).click();
	await page.getByRole('button', { name: 'Easy', exact: true }).click();
	const pool = page.getByRole('button', { name: 'At the pool', exact: true });
	await expect(pool).toBeVisible();
	await pool.click();
	await expect(page).toHaveURL(/\/pool\/[^/]+$/);
	const lanes = page.getByRole('listitem').getByRole('button');
	const next = page.getByRole('button', { name: 'Next', exact: true });
	await expect(lanes.first()).toHaveAttribute('aria-current', 'step');
	const total = await lanes.count();
	for (let at = 1; at < total; at++) {
		await next.click();
		await expect(lanes.nth(at)).toHaveAttribute('aria-current', 'step');
	}
	await next.click();
	await expect(next).toHaveCount(0);

	// The workout and your place come from the device, not from another catalog request.
	await page.route('**/workouts/*.json.gz', (route) => route.abort());
	await page.reload();
	await expect(lanes).toHaveCount(total);
	await expect(next).toHaveCount(0);
	await expect(lanes.last()).toHaveAccessibleName(/, done$/i);
	// A tap goes back to a lane.
	await lanes.first().click();
	await expect(lanes.first()).toHaveAttribute('aria-current', 'step');

	await page.getByRole('button', { name: 'Type it in', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Your swim' });
	await expect(sheet.getByLabel('Time (h:mm)')).not.toHaveValue('');
	await expect(sheet.getByLabel('When')).toHaveCount(0);
	await sheet.getByLabel('Distance (m)').fill('1,000');
	await sheet.getByText('4', { exact: true }).click();
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/activity\/[^/]+$/);
	await expect(page.locator('#main-content')).toContainText('Typed in');
	expect(errors).toEqual([]);
});

for (const [name, width, height] of [
	['phone', 390, 844],
	['small-phone', 360, 640],
	['desktop', 1392, 850]
] as const)
	test(`creates a swim plan and opens its water pages on ${name}`, async ({ page }, testInfo) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.addInitScript(() => {
			Date.now = () => Date.UTC(2026, 11, 22, 12);
		});
		await page.goto('/coach');
		const goal = page.getByRole('button', { name: /^3 km swim/ });
		await expect(goal).toBeVisible();
		await expect(goal.locator('canvas')).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`swim-goals-${name}.png`) });
		await goal.click();
		await page.getByRole('button', { name: /18 March 2027/ }).click();
		await expect(page.getByRole('heading', { name: 'Which days can you train?' })).toBeVisible();
		await page.getByRole('button', { name: 'Create plan' }).click();
		await expect(page.getByRole('region', { name: 'Today' })).toBeVisible({ timeout: 30_000 });
		const coachPool = page.getByRole('button', { name: 'At the pool', exact: true });
		await expect(coachPool).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`swim-coach-${name}.png`) });

		await page.goto('/');
		const homePool = page.getByRole('button', { name: 'At the pool', exact: true });
		await expect(homePool).toBeVisible();
		await expect(page.locator('main svg').first()).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`swim-home-${name}.png`) });
		await homePool.click();
		await expect(page).toHaveURL(/\/pool\/[^/]+$/);
		await expect(page.getByRole('listitem').getByRole('button').first()).toHaveAttribute(
			'aria-current',
			'step'
		);
		expect(errors).toEqual([]);
	});

for (const [name, width, height] of [
	['phone', 390, 844],
	['small-phone', 360, 640],
	['desktop', 1392, 850]
] as const)
	test(`shows swim numbers, races and Athlete on ${name}`, async ({ page }, testInfo) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openSwimYear(page);
		await expect(page.locator('.pull b').filter({ hasText: 'Km a week' })).toBeVisible();
		await expect(page.getByRole('tabpanel').getByRole('row')).toHaveCount(7);
		await expect(page.getByRole('row', { name: /100 m/ })).toBeVisible();
		await expect(page.getByRole('row', { name: /400 m/ })).toBeVisible();
		await expect(page.getByRole('row', { name: /1,500 m/ })).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`swim-time-${name}.png`) });

		await page.getByRole('tab', { name: 'Pace', exact: true }).click();
		await expect(page.locator('.pin.now')).toContainText('/100 m');
		await expect(page.locator('#time-stage')).not.toContainText('/km');
		await page.getByRole('tab', { name: 'Races', exact: true }).click();
		await expect(page.getByRole('button', { name: /1,500 m/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /3 km/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /5 km/ })).toBeVisible();
		await expect(page.locator('#time-stage svg').first()).toBeVisible();
		await page.getByRole('tab', { name: 'Bottles', exact: true }).click();
		await expect(page.locator('#time-stage svg').first()).toBeVisible();

		await page.goto('/athlete');
		await page.getByRole('radio', { name: 'Swim', exact: true }).check({ force: true });
		await expect(page.getByRole('button', { name: /Threshold pace 2:05 \/100 m/ })).toBeVisible();
		await expect(page.getByRole('table', { name: 'Swim zones' })).toBeVisible();
		await expect(page.getByRole('columnheader', { name: 'Min/100 m' })).toBeVisible();
		await expect(page.locator('#main-content')).not.toContainText('/km');
		await expect(page.locator('main svg').first()).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`swim-athlete-${name}.png`) });
		expect(errors).toEqual([]);
	});
