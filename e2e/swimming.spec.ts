// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import type { Recording } from '../src/lib/contexts/analysis/domain/model';
import type { ThresholdEntry } from '../src/lib/contexts/analysis/domain/thresholds';
import { seedAthlete, TODAY } from './fixtures/athlete-year';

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

async function openSwimYear(page: Page) {
	await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
	await page.goto('/time-machine');
	await expect(page.getByText('Ride for a month, then meet yourself here')).toBeVisible();
	await seedAthlete(page, swimYear());
	await page.reload();
	await page.getByRole('radio', { name: 'Swim', exact: true }).check({ force: true });
	await expect(page.getByRole('tab', { name: 'Numbers' })).toBeVisible();
}

test('types a swim, keeps RPE and leaves load unknown without CSS', async ({ page }) => {
	await page.goto('/activities/swim');
	await expect(page.getByRole('heading', { name: 'Typed swim' })).toBeVisible();
	await expect(page.getByLabel('Date')).not.toHaveValue('');
	await page.getByLabel('Distance (metres)').fill('1200');
	await page.getByLabel('Duration (minutes)').fill('36');
	await page.getByLabel('Perceived effort (RPE, optional)').selectOption('7');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/activity\/[^/]+$/);
	await expect(page.locator('#main-content')).toContainText('Typed in');
	const saved = await page.evaluate(async () => {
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
	expect(saved).toMatchObject({
		sport: 'swim',
		typed: true,
		sessionRpe: 7,
		tss: null,
		loadMethod: 'none',
		swim: { distanceM: 1200, durationSeconds: 2160 }
	});
});

test('swims from the Library, keeps pool progress offline and opens typed entry', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/library');
	await page.getByRole('button', { name: 'Swim', exact: true }).click();
	await page.getByRole('button', { name: 'Easy', exact: true }).click();
	const pool = page.getByRole('button', { name: 'At the pool', exact: true });
	await expect(pool).toBeVisible();
	await expect(page.locator('.ask svg').first()).toBeVisible();
	await pool.click();
	await expect(page).toHaveURL(/\/pool\/[^/]+$/);
	const progress = page.locator('#main-content header p');
	await expect(progress).toHaveText(/^0 of \d+ steps done$/);
	const total = Number(/of (\d+)/.exec(await progress.innerText())![1]);
	for (let done = 1; done <= total; done++) {
		await page.locator('.current button.step').click();
		await expect(progress).toHaveText(`${done} of ${total} steps done`);
	}
	await expect(page.getByRole('heading', { name: 'Done', exact: true })).toBeVisible();

	// The workout and its progress come from the device, not from another catalog request.
	await page.route('**/workouts/*.json.gz', (route) => route.abort());
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Done', exact: true })).toBeVisible();
	await expect(progress).toHaveText(`${total} of ${total} steps done`);
	await page.getByRole('button', { name: 'Log this swim' }).click();
	await expect(page).toHaveURL(/\/activities\/swim$/);
	await expect(page.getByRole('heading', { name: 'Typed swim' })).toBeVisible();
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
		const goal = page.getByRole('button', { name: /^3 km open-water swim/ });
		await expect(goal).toBeVisible();
		await expect(goal.locator('svg')).toBeVisible();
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
		await expect(page.locator('#main-content')).toContainText('Step 1 of');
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
