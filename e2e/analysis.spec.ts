// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('GPS and a paired footpod produce a saved graded pace load and progress without power', async ({
	page
}) => {
	test.setTimeout(50000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		const measurement = Object.assign(new EventTarget(), {
			value: new DataView(Uint8Array.of(4, 0, 4, 176).buffer),
			async startNotifications() {
				setInterval(() => measurement.dispatchEvent(new Event('characteristicvaluechanged')), 500);
				return this;
			}
		});
		const gatt = {
			connected: true,
			async connect() {
				return this;
			},
			async getPrimaryService() {
				return { getCharacteristic: async () => measurement };
			}
		};
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				requestDevice: async () =>
					Object.assign(new EventTarget(), { id: 'pod', name: 'Test footpod', gatt })
			}
		});
		Object.defineProperty(navigator, 'geolocation', {
			value: {
				watchPosition(receive: (fix: object) => void) {
					let i = 0;
					const step = () =>
						receive({
							timestamp: Date.now(),
							coords: {
								latitude: 0,
								longitude: i++ * 0.00004,
								accuracy: 2,
								altitude: 15,
								speed: null
							}
						});
					step();
					return setInterval(step, 1000);
				},
				clearWatch: (id: number) => clearInterval(id)
			}
		});
	});
	await page.goto('/settings');
	await page.getByLabel('Device type').selectOption('rscs');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByRole('article', { name: 'Test footpod' }).getByRole('status')).toHaveText(
		'Connected'
	);
	await page.getByRole('link', { name: 'Train', exact: true }).click();
	// Settings has its own Sport picker; wait for the cockpit before choosing the sport.
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Location').selectOption('outdoor');
	await page.getByLabel('Threshold pace').fill('4:10');
	await page.getByRole('button', { name: 'Start with GPS' }).click();
	const main = page.locator('main');
	await expect(main).toContainText('176 spm');
	await expect(main).toContainText('4:10 min/km');
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	await expect(main.getByRole('status').filter({ hasText: 'Recording' })).toBeVisible();
	await expect(main).toContainText(/Elapsed\s*0:(1[7-9]|2\d)/, { timeout: 24000 });
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(main).toContainText('rTSS');
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Pace curve' })).toBeVisible();
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	const saved = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const read = (name: string) =>
			new Promise((resolve, reject) => {
				const request = db.transaction(name).objectStore(name).getAll();
				request.onsuccess = () => resolve(request.result[0]);
				request.onerror = () => reject(request.error);
			});
		const rows = await Promise.all(
			['riding.sessions', 'outdoor.tracks', 'analysis.recordings', 'analysis.samples'].map(read)
		);
		db.close();
		return rows;
	});
	expect(saved.slice(0, 3)).toMatchObject([
		{ sport: 'run' },
		{ sport: 'run' },
		{ sport: 'run', loadMethod: 'rTSS' }
	]);
	// The recording row is a summary; its samples are stored apart under the same ID.
	const recording = saved[2] as { id: string; tss: number };
	const { id, samples } = saved[3] as {
		id: string;
		samples: { power: number | null; grade: number | null }[];
	};
	expect(recording).not.toHaveProperty('samples');
	expect(id).toBe(recording.id);
	expect(samples.every((s) => s.power === null)).toBe(true);
	expect(recording.tss).toBeCloseTo(samples.filter((s) => s.grade === 0).length / 36, 5);
	await page.getByRole('link', { name: 'View progress' }).click();
	await expect(page.getByRole('heading', { name: /PMC/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Pace curve' })).toBeVisible();
	await expect(main.locator('canvas')).toHaveCount(2);
	// The PMC's data as a sortable table, one disclosure down; newest day first.
	await main.getByText(/Show the data as a table \(\d+ rows?\)/).click();
	const pmc = main.getByRole('table', { name: /rTSS fitness/ });
	await expect(pmc.getByRole('columnheader', { name: 'Date' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);
	await expect(pmc.getByRole('row').nth(1)).toContainText(/\d{4}-\d{2}-\d{2}/);
	await pmc.getByRole('button', { name: 'CTL' }).click();
	await expect(pmc.getByRole('columnheader', { name: 'CTL' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await page.getByRole('link', { name: 'View heatmap' }).click();
	await expect(page.getByRole('heading', { name: 'Heatmap' })).toBeVisible();
	await expect(page.getByText(/GPS points in \d+ cells/)).toBeVisible();
	await expect(page.locator('.map')).toBeVisible();
});

/** Metres per degree of latitude for the mean earth radius, matching the fixtures. */
const mPerDegree = (Math.PI * 6_371_000) / 180;

/**
 * Points of a synthetic ride due north: flat 300 m, one steady 6% climb over 5000 m,
 * flat 300 m again, one fix every 10 m. The known answer is one Cat 3 climb of
 * 4940 m, 296 m gain at 6.0%, FIETS 1.8, from 0.3 km to 5.3 km.
 */
function climbingRide(startAt: number) {
	return Array.from({ length: 561 }, (_, i) => {
		const distanceM = i * 10;
		return {
			lat: distanceM / mPerDegree,
			lng: 0,
			at: startAt + i * 1000,
			elevation: distanceM <= 300 ? 0 : Math.min(distanceM - 300, 5000) * 0.06,
			accuracy: null,
			speedMps: null,
			paused: false,
			grade: null
		};
	});
}

/**
 * Seed saved rides straight into IndexedDB as legacy flat rows. The app must open the
 * database at its current version first, so this runs after one real page load.
 */
type ScriptedPoint = {
	lat: number;
	lng: number;
	at: number;
	elevation: number | null;
	accuracy: number | null;
	speedMps: number | null;
	paused: boolean;
	grade: number | null;
};
async function seedTracks(
	page: import('@playwright/test').Page,
	rows: { id: string; sport: string; points: ScriptedPoint[] }[]
) {
	await page.evaluate(async (seed: typeof rows) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		for (const row of seed) {
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction('outdoor.tracks', 'readwrite');
				tx.objectStore('outdoor.tracks').put(row);
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}
		db.close();
	}, rows);
}

test('a saved climbing ride is analyzed into one categorized climb on the climbs page', async ({
	page
}) => {
	await page.goto('/climbs');
	// The app creates its database during its first data load; wait for that to finish.
	await expect(page.getByText('No saved tracks yet.')).toBeVisible();
	await seedTracks(page, [
		{ id: 'climb-ride', sport: 'ride', points: climbingRide(1_700_000_000_000) }
	]);
	await page.reload();

	const row = page.locator('tbody tr');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('0.3 km');
	await expect(row).toContainText('5.3 km');
	await expect(row).toContainText('4940 m');
	await expect(row).toContainText('296 m');
	await expect(row).toContainText('6.0%');
	await expect(row).toContainText('1.8');
	await expect(row).toContainText('Cat 3');
	// The stats strip leads the page with the same climb's totals.
	await expect(page.getByLabel('Climbs on this track')).toContainText(/Climbs\s*1/);
	await expect(page.getByLabel('Climbs on this track')).toContainText(/Total rise\s*296 m/);
	await expect(page.getByLabel('Climbs on this track')).toContainText(/Longest\s*4\.9 km/);
	await expect(page.getByLabel('Climbs on this track')).toContainText(/Hardest\s*Cat 3/);
	await expect(page.locator('[data-climb]')).toHaveCount(1);
	await expect(page.locator('.tmw-climb-cat3')).toHaveCount(1);
});

test('riding the same road twice counts segment rides and exports the climbs as CSV', async ({
	page
}) => {
	// Headless Chromium exposes the File System Access API but has no real picker, so the
	// export would hang there. Removing it makes the export take the classic download path.
	await page.addInitScript(() => {
		const pickers = window as unknown as {
			showOpenFilePicker?: unknown;
			showSaveFilePicker?: unknown;
		};
		delete pickers.showOpenFilePicker;
		delete pickers.showSaveFilePicker;
	});
	await page.goto('/climbs');
	// The app creates its database during its first data load; wait for that to finish.
	await expect(page.getByText('No saved tracks yet.')).toBeVisible();
	await seedTracks(page, [
		{ id: 'ride-a', sport: 'ride', points: climbingRide(1_700_000_000_000) },
		{ id: 'ride-b', sport: 'ride', points: climbingRide(1_700_100_000_000) }
	]);
	await page.reload();

	const segment = page.locator('.segment');
	await expect(segment).toContainText('5.6 km');
	await expect(segment).toContainText('Ridden 2 times');
	await expect(segment).toContainText('Best 9:20 min');
	await segment.click();
	await expect(page.getByText('Best times')).toBeVisible();
	// Both rides completed the segment at the same speed, so both appear in the ledger.
	await expect(page.getByText(/9:20 min on/)).toHaveCount(2);

	const downloaded = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export all climbs as CSV' }).click();
	const download = await downloaded;
	expect(download.suggestedFilename()).toBe('climbs.csv');
	const csv = await readFile(await download.path(), 'utf-8');
	expect(csv.startsWith('id,trackId,')).toBe(true);
	expect(csv).toContain('Cat 3');
});

/**
 * Points of a synthetic ride along one street, offset east per track: two separate
 * outings that never overlap, so the heat cells of each track stay distinct.
 */
function streetRide(startAt: number, lng: number) {
	return Array.from({ length: 200 }, (_, i) => ({
		lat: i * 0.0002,
		lng,
		at: startAt + i * 1000,
		elevation: null,
		accuracy: null,
		speedMps: 5,
		paused: false,
		grade: null
	}));
}

test('the heatmap shows heat cells of two scripted tracks and serves repeats from the local cache', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/heatmap');
	// Honest empty state: no saved track has ever been fabricated into a map.
	await expect(page.getByText('No GPS tracks yet.')).toBeVisible();
	await seedTracks(page, [
		{ id: 'heat-a', sport: 'ride', points: streetRide(1_700_000_000_000, 0) },
		{ id: 'heat-b', sport: 'ride', points: streetRide(1_700_100_000_000, 0.01) }
	]);
	await page.reload();

	await expect(page.getByText(/GPS points in \d+ cells/)).toBeVisible();
	await expect(page.getByText('Computed from your saved tracks.')).toBeVisible();
	await expect(page.locator('.map canvas')).toBeVisible();
	// Two distinct streets at the fine resolution, one street-width apart.
	await page.getByLabel('Cell size').selectOption('0.01');
	await expect(page.getByText(/GPS points in \d+ cells/)).toBeVisible();
	// A sport without saved tracks stays empty, never a fake map.
	await page.getByLabel('Sport').selectOption('run');
	await expect(page.getByText('No GPS tracks yet.')).toBeVisible();
	// Back on the ride, the unchanged input is served from the local cache.
	await page.getByLabel('Sport').selectOption('ride');
	await expect(page.getByText('Read from the local cache.')).toBeVisible();
});

test('dated thresholds entered in Settings prefill the cockpit and can be removed', async ({
	page
}) => {
	await page.goto('/settings');
	const section = page.getByRole('region', { name: 'Training thresholds' });
	await expect(section.getByText('No Ride thresholds yet.')).toBeVisible();
	await section.getByLabel('From', { exact: true }).fill('2026-01-05');
	await section.getByLabel('FTP (W)').fill('250');
	await section.getByLabel('Threshold heart rate (bpm)').fill('170');
	await section.getByRole('button', { name: 'Save thresholds' }).click();
	await expect(section.getByRole('status')).toContainText('Saved Ride thresholds from 2026-01-05.');
	const table = section.getByRole('table', { name: 'Ride thresholds, newest first' });
	await expect(table.getByRole('row', { name: /2026-01-05/ })).toContainText('250 W');
	await expect(table.getByRole('row', { name: /2026-01-05/ })).toContainText('170 bpm');

	// Running uses pace, never FTP, and keeps its own history.
	await section.getByLabel('Sport').selectOption('run');
	await expect(section.getByLabel('FTP (W)')).toHaveCount(0);
	await section.getByLabel('Threshold pace (m:ss/km)').fill('4:30');
	await section.getByRole('button', { name: 'Save thresholds' }).click();
	await expect(section.getByRole('table', { name: 'Run thresholds, newest first' })).toContainText(
		'4:30 min/km'
	);

	await page.goto('/player');
	await expect(page.getByLabel('FTP (W)')).toHaveValue('250');
	await expect(page.getByLabel('Threshold heart rate (bpm)')).toHaveValue('170');
	await expect(page.getByText(/Filled in from your thresholds in/)).toBeVisible();
	await page.getByLabel('Sport').selectOption('run');
	await expect(page.getByLabel('Threshold pace (m:ss/km)')).toHaveValue('4:30');

	await page.goto('/settings');
	await section.getByRole('button', { name: 'Remove thresholds from 2026-01-05' }).click();
	await section.getByRole('button', { name: 'Remove 2026-01-05' }).click();
	await expect(section.getByText('No Ride thresholds yet.')).toBeVisible();
	await page.goto('/player');
	await expect(page.getByLabel('FTP (W)')).toHaveValue('');
});

test('Settings proposes earlier FTP from stored 20-minute bests and saves them only when added', async ({
	page
}) => {
	await page.goto('/settings');
	const section = page.getByRole('region', { name: 'Training thresholds' });
	await expect(section.getByText('No Ride thresholds yet.')).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const curve = (value: number) => ({
			tss: null,
			loadMethod: 'none',
			powerCurve: [{ seconds: 1200, value }]
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			const store = tx.objectStore('analysis.recordings');
			store.put({
				id: 'early',
				sport: 'ride',
				recordedAt: Date.parse('2025-03-10T09:00:00Z'),
				durationMinutes: 60,
				performance: curve(240)
			});
			store.put({
				id: 'later',
				sport: 'ride',
				recordedAt: Date.parse('2025-04-12T09:00:00Z'),
				durationMinutes: 75,
				performance: curve(280)
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();

	await section.getByRole('button', { name: 'Find estimates' }).click();
	const proposed = section.getByRole('table', { name: 'Estimated Ride FTP, oldest first' });
	await expect(proposed.getByRole('row', { name: /2025-03-01/ })).toContainText('228 W');
	await expect(proposed.getByRole('row', { name: /2025-03-01/ })).toContainText(
		'240 W on 2025-03-10'
	);
	await expect(proposed.getByRole('row', { name: /2025-04-01/ })).toContainText('266 W');
	// Proposals are not history until the athlete adds them.
	await expect(section.getByText('No Ride thresholds yet.')).toBeVisible();

	await section.getByRole('button', { name: 'Add 2 estimates' }).click();
	await expect(section.getByRole('status').last()).toContainText(
		'Added 2 estimated FTP entries from 2025-03-01.'
	);
	const history = section.getByRole('table', { name: 'Ride thresholds, newest first' });
	await expect(history.getByRole('row', { name: /2025-04-01/ })).toContainText('266 W (estimated)');
	await expect(history.getByRole('row', { name: /2025-03-01/ })).toContainText('228 W (estimated)');

	// With a typed FTP before every ride, nothing earlier is left to estimate.
	await section.getByLabel('From', { exact: true }).fill('2025-01-01');
	await section.getByLabel('FTP (W)').fill('250');
	await section.getByRole('button', { name: 'Save thresholds' }).click();
	await expect(history.getByRole('row', { name: /2025-01-01/ })).toContainText('250 W');
	await expect(history.getByRole('row', { name: /2025-01-01/ })).not.toContainText('estimated');
	await section.getByRole('button', { name: 'Find estimates' }).click();
	await expect(
		section.getByText(/No estimates: no Ride activity before your first FTP/)
	).toBeVisible();
});

test('Settings estimates threshold pace from runs and saves it only when chosen', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/settings');
	const section = page.getByRole('region', { name: 'Training thresholds' });
	await section.getByLabel('Sport').selectOption('run');
	await expect(section.getByText('No Run thresholds yet.')).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const curve = (points: Record<number, number>) => ({
			tss: null,
			loadMethod: 'none',
			paceCurve: Object.entries(points).map(([seconds, value]) => ({
				seconds: Number(seconds),
				value
			}))
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			const store = tx.objectStore('analysis.recordings');
			// Critical speed 4 m/s (4:10/km) with D′ 200 m: 5 and 20 minutes at model paces.
			store.put({
				id: 'intervals',
				sport: 'run',
				recordedAt: Date.parse('2026-12-01T07:00:00Z'),
				durationMinutes: 45,
				performance: curve({ 300: 300000 / 1400 })
			});
			store.put({
				id: 'test-run',
				sport: 'run',
				recordedAt: Date.parse('2026-12-08T07:00:00Z'),
				durationMinutes: 50,
				performance: curve({ 1200: 1200000 / 5000, 1800: 245.2 })
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await section.getByLabel('Sport').selectOption('run');

	await section.getByRole('button', { name: 'Find pace estimates' }).click();
	await expect(section.getByText(/4:10 min\/km \(D′ 200 m\)/)).toBeVisible();
	await expect(section.getByLabel('Run you did as a 30-minute test')).toContainText(
		'2026-12-08: best 30 min 4:06 min/km'
	);
	// Estimates are not history until the athlete saves one.
	await expect(section.getByText('No Run thresholds yet.')).toBeVisible();

	await section.getByRole('button', { name: 'Save 4:10 min/km from 2026-12-01' }).click();
	await expect(section.getByRole('status').last()).toContainText(
		'Saved an estimated Run threshold pace of 4:10 min/km from 2026-12-01.'
	);
	const history = section.getByRole('table', { name: 'Run thresholds, newest first' });
	await expect(history.getByRole('row', { name: /2026-12-01/ })).toContainText(
		'4:10 min/km (estimated)'
	);
});

test('an imported activity is analyzed in the background and its page reads the stored result', async ({
	page
}) => {
	await page.goto('/settings');
	const fit = await readFile('src/lib/formats/__fixtures__/ride.fit');
	await page.getByLabel('Strava export or activity file').setInputFiles({
		name: 'morning_ride.fit',
		mimeType: 'application/octet-stream',
		buffer: fit
	});
	await expect(page.getByText('1 imported')).toBeVisible();
	const status = page.getByRole('region', { name: 'Activity analysis' });
	await expect(status.getByText('All stored activities are analyzed.')).toBeVisible();
	await page.getByRole('link', { name: 'View imported activities' }).click();
	await page.getByRole('link', { name: /2026/ }).click();
	await expect(page.getByRole('heading', { name: 'Power curve' })).toBeVisible();
	// The 1 s best effort exists only after the worker analyzed the stored samples.
	await expect(page.locator('main')).toContainText('180 W');
	await expect(page.getByText('Analysis pending')).toHaveCount(0);
});
