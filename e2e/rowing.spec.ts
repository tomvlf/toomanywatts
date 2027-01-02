// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import type { Recording } from '../src/lib/contexts/analysis/domain/model';
import type { ThresholdEntry } from '../src/lib/contexts/analysis/domain/thresholds';
import { seedAthlete, TODAY } from './fixtures/athlete-year';
import { finishRide, saveRide, startRide, useSimulator } from './ride';
import { openSettings } from './settings-panel';

const DAY = 86_400_000;
const today = Date.parse(`${TODAY}T00:00:00Z`);

/** A synthetic rower with a dated FTP, power curves and fixed-distance bests, and no weight. */
function rowYear(): { recordings: Recording[]; thresholds: ThresholdEntry[] } {
	const recordings = Array.from({ length: 70 }, (_, back) => {
		const form = 1 + back / 500;
		const summary = {
			distanceM: 9000,
			movingSeconds: 2400,
			elevationGainM: null,
			avgSpeedKmh: 13.5,
			avgHr: 142,
			avgPower: 170,
			workKj: 400,
			source: 'samples' as const
		};
		return {
			id: `row-${back}`,
			sport: 'row',
			kind: back % 3 ? 'indoor' : 'on-water',
			recordedAt: today - back * DAY + 9 * 3_600_000,
			durationMinutes: 40,
			tss: 45,
			loadMethod: 'powerTSS',
			summary,
			performance: {
				tss: 45,
				loadMethod: 'powerTSS',
				summary,
				powerCurve: [
					{ seconds: 60, value: Math.round(360 / form) },
					{ seconds: 300, value: Math.round(262 / form) },
					{ seconds: 1200, value: Math.round(226 / form) },
					{ seconds: 3600, value: Math.round(212 / form) }
				],
				distanceEfforts: [
					{ metres: 500, seconds: Math.round(104 * form) },
					{ metres: 1000, seconds: Math.round(216 * form) },
					{ metres: 2000, seconds: Math.round(452 * form) },
					{ metres: 5000, seconds: Math.round(1200 * form) },
					{ metres: 6000, seconds: Math.round(1452 * form) }
				]
			}
		} satisfies Recording;
	});
	const thresholds = [60, 5].map((back, index) => ({
		id: `row-ftp-${back}`,
		sport: 'row',
		effectiveFrom: today - back * DAY,
		ftp: index === 0 ? 195 : 215,
		paceSeconds: null,
		hr: null,
		enteredAt: 0
	}));
	return { recordings, thresholds };
}

/** Makes the athlete a rower: an FTP for rowing is enough to show the sport. */
async function seedRower(page: Page, year = false) {
	const { recordings, thresholds } = rowYear();
	await page.goto('/time-machine');
	// These words come after the first reading, so the app has made its database.
	await expect(page.getByText('Ride for a month, then meet yourself here')).toBeVisible();
	await seedAthlete(page, year ? { recordings, thresholds } : { thresholds: [thresholds[1]] });
}

test('somebody who never rows sees no rowing, a rower does', async ({ page }) => {
	await page.goto('/library');
	const sports = page.getByRole('group', { name: 'Sport' }).getByRole('button');
	await expect(sports).toHaveCount(2);
	await page.goto('/player');
	await expect(page.getByRole('radio', { name: 'Run', exact: true })).toBeAttached();
	await expect(page.getByRole('radio', { name: 'Row', exact: true })).toHaveCount(0);

	await seedRower(page);
	await page.goto('/library');
	await expect(sports).toHaveCount(3);
	// A rower gets workouts in minutes and watts, and can start one from here.
	await page.getByRole('button', { name: 'Row', exact: true }).click();
	await page.getByRole('button', { name: 'Hard', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
	await page.goto('/player');
	await expect(page.getByRole('radio', { name: 'Row', exact: true })).toBeAttached();
	// Rowing brings nothing of swimming along.
	await page.goto('/activities');
	await expect(page.getByRole('button', { name: 'Type a swim in' })).toHaveCount(0);
});

for (const [name, width, height] of [
	['phone', 390, 844],
	['small-phone', 360, 640],
	['desktop', 1392, 850]
] as const)
	test(`rows on the simulator with a split and strokes, and saves it on ${name}`, async ({
		page
	}, testInfo) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height });
		await seedRower(page);
		await page.goto('/player');
		await page.getByRole('radio', { name: 'Row', exact: true }).check({ force: true });
		await useSimulator(page);
		await startRide(page, 'free row');
		const live = page.getByRole('region', { name: 'Live ride' });
		await expect(live).toContainText(/\/500\s?m\s*2:\d\d/);
		await expect(live).toContainText('Strokes');
		await expect(live).not.toContainText('km/h');
		await expect(live).not.toContainText('rpm');
		const wide = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		);
		expect(wide).toBeLessThanOrEqual(0);
		await page.screenshot({ path: testInfo.outputPath(`row-live-${name}.png`) });
		await finishRide(page);
		await page.screenshot({ path: testInfo.outputPath(`row-finish-${name}.png`) });
		await saveRide(page);
		await expect(page).toHaveURL(/\/activity\/[^/]+$/);
		const main = page.locator('#main-content');
		await expect(main).toContainText('/500\u00a0m');
		await expect(main).not.toContainText('km/h');
		await page.screenshot({ path: testInfo.outputPath(`row-activity-${name}.png`) });
		expect(errors).toEqual([]);
	});

test('rows a workout with four figures on screen and no resistance to set', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await seedRower(page);
	await page.goto('/workout/library%3Arow-threshold-2x15min');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await useSimulator(page);
	await page.getByRole('button', { name: /^Start Threshold/ }).click();
	const live = page.getByRole('region', { name: 'Live ride' });
	await expect(live).toContainText(/\/500\s?m\s*2:\d\d/);
	// The watts of the step come from the rowing FTP of 215 W.
	await expect(live).toContainText(/of \d+ W/);
	// The app never sets a rowing machine: only the intensity of the workout can change.
	await expect(live.getByRole('slider', { name: 'Intensity' })).toBeVisible();
	await page.keyboard.press('e');
	await expect(live).not.toContainText('ERG');
	const figures = live.locator('dl > div');
	await expect(figures).toHaveCount(4);
	for (const figure of await figures.all()) {
		const box = (await figure.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(390);
	}
});

test('imports a row from a file as a row on the water, with its split', async ({ page }) => {
	// Forty points, ten seconds and about 35 metres apart: 3.5 m/s, or 2:23 per 500 m.
	const points = Array.from({ length: 40 }, (_, i) => {
		const time = new Date(Date.UTC(2026, 11, 20, 9, 0, i * 10)).toISOString();
		return `<trkpt lat="${(51.05 + i * 0.000315).toFixed(6)}" lon="3.72"><time>${time}</time></trkpt>`;
	});
	await openSettings(page, 'import');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'row.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(
			`<?xml version="1.0"?><gpx version="1.1" creator="e2e"><trk><name>Canal</name><type>rowing</type><trkseg>${points.join('')}</trkseg></trk></gpx>`
		)
	});
	await expect(page.getByText('1 imported').first()).toBeVisible();
	await page.goto('/activities');
	const list = page.getByRole('region', { name: 'Activities' });
	await expect(list).toContainText('Row on the water');
	await list.getByRole('link').first().click();
	await expect(page).toHaveURL(/\/activity\/[^/]+$/);
	const main = page.locator('#main-content');
	await expect(main).toContainText(/2:2\d/);
	await expect(main).toContainText('/500\u00a0m');
	await expect(main).not.toContainText('/km');
});

for (const [name, width, height, goalName] of [
	['phone', 390, 844, /^2,000 m row/],
	['small-phone', 360, 640, /^Head race/],
	['desktop', 1392, 850, /^Row half marathon/]
] as const)
	test(`creates a rowing plan and opens its pages on ${name}`, async ({ page }, testInfo) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.addInitScript(() => {
			Date.now = () => Date.UTC(2026, 11, 22, 12);
		});
		await page.goto('/coach');
		const goal = page.getByRole('button', { name: goalName });
		await expect(goal).toBeVisible();
		await expect(goal.locator('canvas')).toBeVisible();
		await goal.scrollIntoViewIfNeeded();
		await page.screenshot({ path: testInfo.outputPath(`row-goals-${name}.png`) });
		await goal.click();
		await page.getByRole('button', { name: /18 March 2027/ }).click();
		await expect(page.getByRole('heading', { name: 'Which days can you train?' })).toBeVisible();
		await page.getByRole('button', { name: 'Create plan' }).click();
		await expect(page.getByRole('region', { name: 'Today' })).toBeVisible({ timeout: 30_000 });
		await page.screenshot({ path: testInfo.outputPath(`row-coach-${name}.png`) });

		await page.goto('/');
		// Unlike a swim, a row can be recorded by the app.
		const start = page.locator('#main-content').getByRole('button', { name: 'Start', exact: true });
		await expect(start).toBeVisible();
		await expect(page.locator('main svg').first()).toBeVisible();
		await expect(page.getByRole('button', { name: 'At the pool', exact: true })).toHaveCount(0);
		await page.screenshot({ path: testInfo.outputPath(`row-home-${name}.png`) });
		await start.click();
		await expect(page).toHaveURL(/\/player/);
		expect(errors).toEqual([]);
	});

for (const [name, width, height] of [
	['phone', 390, 844],
	['small-phone', 360, 640],
	['desktop', 1392, 850]
] as const)
	test(`shows rowing numbers, races and Athlete on ${name}`, async ({ page }, testInfo) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		await seedRower(page, true);
		await page.reload();
		await page.getByRole('radio', { name: 'Row', exact: true }).check({ force: true });
		await expect(page.getByRole('tab', { name: 'Numbers' })).toBeVisible();
		await expect(page.getByRole('row', { name: /2,000 m/ })).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`row-time-${name}.png`) });

		await page.getByRole('tab', { name: 'Races', exact: true }).click();
		const races = page.getByRole('group', { name: 'Where' }).getByRole('button');
		await expect(races).toHaveText([/2,000 m/, /6 km/, /Half marathon/]);
		// The watts alone give a rowing time, so nobody is asked for a weight.
		await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveCount(0);
		await expect(page.locator('#time-stage')).toContainText(/\d:\d\d/);
		// No race button is narrower than its own words.
		expect(
			await races.evaluateAll(
				(all) => all.filter((one) => one.scrollWidth > one.clientWidth + 1).length
			)
		).toBe(0);
		await page.screenshot({ path: testInfo.outputPath(`row-races-${name}.png`) });
		await page.getByRole('tab', { name: 'Power', exact: true }).click();
		await expect(page.locator('.pin.now')).toContainText('W');
		await page.getByRole('tab', { name: 'Bottles', exact: true }).click();
		await expect(page.locator('#time-stage svg').first()).toBeVisible();

		await page.goto('/athlete');
		await page.getByRole('radio', { name: 'Row', exact: true }).check({ force: true });
		await expect(page.getByRole('button', { name: /215 W/ })).toBeVisible();
		await expect(page.getByRole('table', { name: 'Row zones' })).toBeVisible();
		await expect(page.locator('main svg').first()).toBeVisible();
		await page.screenshot({ path: testInfo.outputPath(`row-athlete-${name}.png`) });
		expect(errors).toEqual([]);
	});
