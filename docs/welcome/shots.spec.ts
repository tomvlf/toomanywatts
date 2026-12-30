// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { recordings, seedAthlete, thresholds, TODAY } from '../../e2e/fixtures/athlete-year';
import { installCoachClock, seedCoachSeason } from '../../e2e/fixtures/coach-season';
import { closeOptions, openOptions } from '../../e2e/ride';
import { seedRides, welcomeRide } from './roads';

/** The app's own screens with the sample riders of the end-to-end tests: nobody's real data. */
const out = fileURLToPath(new URL('../../test-results/welcome-raw/', import.meta.url));
const SIZES = {
	phone: { width: 390, height: 800, deviceScaleFactor: 2 },
	desk: { width: 1280, height: 800, deviceScaleFactor: 1.5 }
} as const;
type Size = keyof typeof SIZES;

async function open(browser: Browser, size: Size) {
	const { deviceScaleFactor, ...viewport } = SIZES[size];
	const page = await browser.newPage({
		viewport,
		deviceScaleFactor,
		reducedMotion: 'reduce',
		colorScheme: 'light'
	});
	// The test server's certificate does not allow a service worker; the page would say so.
	await page.addInitScript(() =>
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: null })
		})
	);
	return page;
}
async function shoot(page: Page, name: string, wait = 1500) {
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await page.waitForTimeout(wait);
	await page.screenshot({ path: `${out}${name}.png`, animations: 'disabled' });
}
async function visit(page: Page, path: string, name: string, wait?: number) {
	await page.goto(path);
	await expect(page.locator('main h1').first()).toBeAttached({ timeout: 30_000 });
	await page.waitForLoadState('networkidle');
	await shoot(page, name, wait);
}

for (const size of Object.keys(SIZES) as Size[]) {
	test(`${size} activity`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		// Open the app once so the database exists and has migrated, then seed one ride.
		await page.goto('/');
		await expect(page.locator('main')).toBeAttached({ timeout: 30_000 });
		const ride = welcomeRide(TODAY);
		await page.evaluate(async (ride) => {
			const points = ride.segments[0]!.points;
			const start = points[0]!.at;
			const span = points[points.length - 1]!.at - start;
			// The activity page reads track moments and samples on one relative timeline.
			const rel = points.map((p) => ({ ...p, at: p.at - start }));
			// One sample per second, derived from the track: power follows grade and speed,
			// heart rate follows power with a slow drift, cadence drops on the steep parts.
			const samples: {
				at: number;
				power: number;
				hr: number;
				cadence: number;
				speedMps: number;
				grade: number;
			}[] = [];
			let i = 0;
			for (let ms = 0; ms <= span; ms += 1000) {
				while (i < rel.length - 2 && rel[i + 1]!.at <= ms) i++;
				const a = rel[i]!;
				const b = rel[i + 1] ?? a;
				const t = b.at > a.at ? (ms - a.at) / (b.at - a.at) : 0;
				const speedMps = a.speedMps + (b.speedMps - a.speedMps) * t;
				const elevation = a.elevation + (b.elevation - a.elevation) * t;
				let j = i;
				while (j < rel.length - 2 && rel[j + 1]!.at <= ms + 1000) j++;
				const c = rel[j]!;
				const d = rel[j + 1] ?? c;
				const u = d.at > c.at ? (ms + 1000 - c.at) / (d.at - c.at) : 0;
				const next = c.elevation + (d.elevation - c.elevation) * u;
				const grade = speedMps > 0 ? ((next - elevation) / speedMps) * 100 : 0;
				const power = Math.min(
					430,
					Math.max(60, Math.round(95 + speedMps * 9 + Math.max(0, grade) * 24 + 14 * Math.sin(ms / 9000)))
				);
				samples.push({
					at: ms,
					power,
					hr: Math.min(178, Math.max(95, Math.round(98 + power * 0.2 + (ms / 3_600_000) * 6 + 3 * Math.sin(ms / 5000)))),
					cadence: Math.min(105, Math.max(55, Math.round(90 - Math.max(0, grade) * 2.2 + 2 * Math.sin(ms / 6000)))),
					speedMps: Math.round(speedMps * 100) / 100,
					grade: Math.round(grade * 10) / 10
				});
			}
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction(['outdoor.tracks', 'analysis.recordings', 'analysis.samples'], 'readwrite');
				tx.objectStore('outdoor.tracks').put({ ...ride, segments: [{ points: rel }] });
				tx.objectStore('analysis.recordings').put({
					id: 'welcome-ride',
					name: 'Kwaremont, Paterberg and Koppenberg',
					sport: 'ride',
					trackId: ride.id,
					recordedAt: start,
					durationMinutes: Math.round(span / 60_000),
					thresholds: { ftp: 255 },
					analysis: { version: 1, analyzedAt: start + 3_600_000, thresholdSource: 'session', thresholdEntryIds: [] }
				});
				tx.objectStore('analysis.samples').put({ id: 'welcome-ride', samples });
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		}, ride);
		await visit(page, '/activity/welcome-ride', `activity-${size}`, 6000);
	});

	test(`${size} season`, async ({ browser }) => {
		const page = await open(browser, size);
		await installCoachClock(page, '2027-02-04');
		await seedCoachSeason(page);
		await visit(page, '/', `home-${size}`);
		await visit(page, '/coach', `coach-${size}`);
		await visit(page, '/calendar', `calendar-${size}`);
		await visit(page, '/library', `library-${size}`);
	});
	test(`${size} roads`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		await page.goto('/climbs');
		await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible({ timeout: 30_000 });
		await seedRides(page, TODAY);
		await page.reload();
		const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
		await expect(rows.filter({ hasText: 'Oude Kwaremont' })).toBeAttached({ timeout: 60_000 });
		// Wait until the last ride is searched: the list then stops growing.
		let before = -1;
		await expect(async () => {
			const now = await rows.count();
			const same = now === before;
			before = now;
			expect(same).toBe(true);
		}).toPass({ intervals: [3000], timeout: 60_000 });
		await shoot(page, `climbs-${size}`, 2000);
		await rows.filter({ hasText: 'Oude Kwaremont' }).click();
		await expect(page.getByRole('dialog').getByRole('listitem').first()).toBeVisible();
		await shoot(page, `climb-${size}`, 1500);
		await page.goto('/heatmap');
		await expect(page.getByText(/km of roads/)).toBeVisible({ timeout: 60_000 });
		await shoot(page, `heatmap-${size}`, 3000);
	});
	test(`${size} year`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		await page.goto('/time-machine');
		await page.waitForLoadState('networkidle');
		await seedAthlete(page, { recordings: recordings(), thresholds: thresholds() });
		await visit(page, '/athlete', `athlete-${size}`);
		await visit(page, '/time-machine', `time-${size}`);
		for (const tab of ['Climbs', 'Power', 'Bottles']) {
			await page.getByRole('tab', { name: tab }).click();
			await shoot(page, `time-${tab.toLowerCase().replace(' ', '-')}-${size}`);
		}
	});
	test(`${size} ride`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
		await page.getByRole('button', { name: 'Start', exact: true }).click();
		await openOptions(page);
		await page.getByRole('checkbox', { name: 'Simulator' }).check();
		await page.getByLabel('FTP (W)').fill('250');
		await closeOptions(page);
		await page
			.getByRole('button', { name: /^Start (?!Free|Outside)/ })
			.first()
			.click();
		await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
		const skip = page.getByRole('button', { name: 'Skip' });
		await expect(async () => {
			await skip.click();
			await expect(page.locator('.record h2')).toHaveText(/^Interval 2 of/, { timeout: 1200 });
		}).toPass();
		await shoot(page, `ride-${size}`, 25_000);
	});
}

test('share', async ({ browser }) => {
	const page = await browser.newPage({
		viewport: { width: 1200, height: 630 },
		reducedMotion: 'reduce'
	});
	await page.goto('/welcome.html');
	await page.waitForLoadState('networkidle');
	await page.screenshot({
		path: fileURLToPath(new URL('../../static/welcome-assets/share.jpg', import.meta.url)),
		quality: 82
	});
});
