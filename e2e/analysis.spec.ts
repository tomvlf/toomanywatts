// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { closeOptions, finishRide, openOptions, saveRide, startRide } from './ride';
import { readFile } from 'node:fs/promises';
import { encodeFit } from '../src/lib/formats/fit';
import { closeSettings, openSettings } from './settings-panel';

test('GPS and a paired footpod produce a saved graded pace load and progress without power', async ({
	page
}) => {
	// It rides for 17 s and is the file's first test, so it also waits for a cold dev server.
	test.setTimeout(90000);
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
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await page.getByLabel('Device type').selectOption('rscs');
	await page.getByRole('button', { name: 'Connect type' }).click();
	await expect(page.getByRole('article', { name: 'Test footpod' }).getByRole('status')).toHaveText(
		'Connected'
	);
	await closeSettings(page);
	await page.getByRole('button', { name: 'Train', exact: true }).click();
	await page
		.getByRole('dialog', { name: 'Train' })
		.getByRole('link', { name: 'Free ride' })
		.click();
	// Settings has its own Sport picker; wait for the cockpit before choosing the sport.
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await page.getByRole('radio', { name: 'Run' }).click();
	await openOptions(page);
	await page.getByLabel('Threshold pace').fill('4:10');
	await closeOptions(page);
	await startRide(page, 'outside');
	const main = page.locator('main');
	const live = page.getByRole('region', { name: 'Live ride' });
	await expect(live.getByRole('heading', { name: 'Outside' })).toBeVisible();
	await expect(live).toContainText('176 spm');
	await expect(live).toContainText(/4:10\s*\/km/);
	await expect(live).not.toContainText(/power|FTP|\bW\b/i);
	await expect(live).toContainText(/Time\s*0:(1[7-9]|2\d)/, { timeout: 24000 });
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await page.getByRole('button', { name: 'How this is calculated' }).click();
	const notes = page.getByRole('dialog', { name: 'How this is calculated' });
	await expect(notes).toContainText('rTSS');
	await page.reload();
	await expect(page.getByRole('button', { name: 'Charts and tables' })).toBeVisible();
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	await page.getByRole('button', { name: 'Charts and tables' }).click();
	const charts = page.getByRole('dialog', { name: 'Charts and tables' });
	await expect(charts.getByRole('heading', { name: 'Pace curve' })).toBeVisible();
	await expect(charts).not.toContainText(/power|FTP|\bW\b/i);
	await page.keyboard.press('Escape');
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
	await page.getByRole('link', { name: 'Fitness and form' }).click();
	// Fitness and form live on the Bottles tab of the Time machine.
	await expect(page).toHaveURL(/\/time-machine#bottles$/);
	// One short activity is not a year yet: the Time machine's empty state stands instead.
	await expect(page.getByText('Ride for a month, then meet yourself here')).toBeVisible();
	// No copy of the activity's analysis; the old PMC chart is gone.
	await expect(page.getByRole('heading', { name: 'Pace curve' })).toHaveCount(0);
	await expect(page.getByRole('region', { name: /PMC/ })).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	// Old Progress links and bookmarks land on Athlete.
	await page.goto('/progress');
	await expect(page).toHaveURL(/\/athlete$/);
	await page.goto('/heatmap');
	await expect(page.getByRole('heading', { name: 'Heatmap', level: 1 })).toBeAttached();
	// The heatmap opens on every sport, so this run shows without choosing it.
	await expect(page.getByRole('button', { name: 'All sports' })).toBeVisible();
	await expect(page.getByText(/km of roads/)).toBeVisible();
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
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedTracks(page, [
		{ id: 'climb-ride', sport: 'ride', points: climbingRide(1_700_000_000_000) }
	]);
	await page.reload();

	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
	await expect(rows).toHaveCount(1);
	// Best time is the ascent's own first-to-last-fix time: the 4940 m climb at 10 m/s,
	// one fix a second, not the whole 561-second ride. One ascent is a measured time.
	await expect(rows).toHaveText(/Unnamed climb\s*4\.9 km, 6\.0%\s*Best 8:13/);
	// The sheet draws the hill from the ride's own altitude and carries the same numbers.
	await rows.click();
	const sheet = page.getByRole('dialog', { name: 'Unnamed climb' });
	await expect(sheet).toContainText(/Length\s*4\.9 km\s*Up\s*296 m\s*Average\s*6\.0%/);
	const hill = sheet.getByRole('slider', { name: 'Along the climb' });
	await hill.press('End');
	await expect(hill).toHaveAttribute('aria-valuetext', '4.9 km, 6%, 293 m high');
	// The detail page carries the rest of the known answer.
	await sheet.getByRole('link', { name: 'All numbers' }).click();
	await expect(page.getByLabel('Climb summary')).toContainText(/FIETS\s*1\.8/);
});

test('riding the same climb twice counts both rides and Settings exports the climbs as CSV', async ({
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
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedTracks(page, [
		{ id: 'ride-a', sport: 'ride', points: climbingRide(1_700_000_000_000) },
		{ id: 'ride-b', sport: 'ride', points: climbingRide(1_700_100_000_000) }
	]);
	await page.reload();

	// A hill ridden twice is one row: it counts both ascents and shows the fastest ascent's
	// own time, never the ride's duration (9:20 min).
	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('8:13');
	await rows.click();
	const times = page.getByRole('dialog', { name: 'Unnamed climb' }).getByRole('listitem');
	await expect(times).toHaveCount(2);
	await expect(times).toContainText(['8:13', '8:13']);
	await page.goBack();
	await expect(page.getByRole('dialog')).toHaveCount(0);

	await openSettings(page, 'climbs');
	const downloaded = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export CSV' }).click();
	const download = await downloaded;
	expect(download.suggestedFilename()).toBe('climbs.csv');
	const csv = await readFile(await download.path(), 'utf-8');
	expect(csv.startsWith('id,name,trackId,')).toBe(true);
	expect(csv).toContain('Cat 3');
	// The export keeps every ascent, one line per ride.
	const [, ...ascents] = csv.trim().split(/\r?\n/);
	expect(ascents.map((line) => line.split(',')[2]).sort()).toEqual(['ride-a', 'ride-b']);
	await expect(page.getByText('Climbs exported as climbs.csv.')).toBeVisible();
});

test('dated thresholds entered on Athlete prefill the cockpit and can be removed', async ({
	page
}) => {
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const ftpRow = panel.getByRole('button', { name: /^FTP/ });
	await expect(ftpRow).toContainText('--');

	// Each field has its own sheet; saving one merges into the same date's entry.
	await ftpRow.click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	await ftp.getByRole('textbox', { name: 'FTP' }).fill('250');
	await ftp.getByLabel('From', { exact: true }).fill('2026-01-05');
	await ftp.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(ftp.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	await panel.getByRole('button', { name: /^Threshold heart rate/ }).click();
	const hr = page.getByRole('dialog', { name: 'Threshold heart rate' });
	await hr.getByRole('textbox', { name: 'Threshold heart rate' }).fill('170');
	await hr.getByLabel('From', { exact: true }).fill('2026-01-05');
	await hr.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(hr.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	await panel.getByRole('button', { name: /^Weight/ }).click();
	const kg = page.getByRole('dialog', { name: 'Body weight' });
	await kg.getByRole('textbox', { name: 'Body weight' }).fill('heavy');
	await kg.getByLabel('From', { exact: true }).fill('2026-01-05');
	await kg.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(kg.getByRole('alert')).toContainText('Enter body weight in kg, for example 72.5.');
	await kg.getByRole('textbox', { name: 'Body weight' }).fill('72,5');
	await kg.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(kg.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	// The rows show the values in effect.
	await expect(ftpRow).toContainText('250 W');
	await expect(panel.getByRole('button', { name: /^Threshold heart rate/ })).toContainText(
		'170 bpm'
	);
	await expect(panel.getByRole('button', { name: /^Weight/ })).toContainText('72.5 kg');

	// Running uses pace, never FTP, and keeps its own history.
	await page.getByRole('radio', { name: 'Run' }).check();
	await expect(panel.getByRole('button', { name: /^FTP/ })).toHaveCount(0);
	await panel.getByRole('button', { name: /^Threshold pace/ }).click();
	const pace = page.getByRole('dialog', { name: 'Threshold pace' });
	await pace.getByRole('textbox', { name: 'Threshold pace' }).fill('4:30');
	await pace.getByLabel('From', { exact: true }).fill('2026-01-05');
	await pace.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(pace.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await expect(pace.locator('.past li')).toContainText('4:30 min/km');
	await page.keyboard.press('Escape');

	await page.goto('/player');
	await openOptions(page);
	await expect(page.getByLabel('FTP (W)')).toHaveValue('250');
	await expect(page.getByLabel('Threshold heart rate (bpm)')).toHaveValue('170');
	await closeOptions(page);
	await page.getByRole('radio', { name: 'Run' }).click();
	await openOptions(page);
	await expect(page.getByLabel('Threshold pace (m:ss/km)')).toHaveValue('4:30');

	await page.goto('/athlete');
	// A full load opens on the default sport; the ride entry is removed in its sheet.
	await ftpRow.click();
	const again = page.getByRole('dialog', { name: 'FTP' });
	await again.getByRole('button', { name: 'Remove FTP from 5 Jan 2026' }).click();
	await again.getByRole('button', { name: 'Remove 5 Jan 2026' }).click();
	await expect(again.getByRole('status')).toContainText('Removed · 5 Jan 2026');
	await page.keyboard.press('Escape');
	await expect(ftpRow).toContainText('--');
	// Only the FTP is gone: the heart rate and weight of that date stay.
	await expect(panel.getByRole('button', { name: /^Threshold heart rate/ })).toContainText(
		'170 bpm'
	);
	await expect(panel.getByRole('button', { name: /^Weight/ })).toContainText('72.5 kg');
	await page.goto('/player');
	await openOptions(page);
	await expect(page.getByLabel('FTP (W)')).toHaveValue('');
});

test('an imported ride sets an estimated FTP before it is analyzed, so it gets a load', async ({
	page
}) => {
	test.setTimeout(40000);
	// 25 minutes at a steady 250 W, recorded every second.
	const startedAt = Date.parse('2025-03-10T09:00:00Z');
	const fit = encodeFit({
		sport: 'ride',
		startedAt,
		laps: [],
		samples: Array.from({ length: 1500 }, (_, i) => ({
			at: startedAt + i * 1000,
			power: 250,
			hr: null,
			cadence: 90,
			speed: 9,
			lat: null,
			lng: null,
			alt: null
		}))
	});
	if (!fit.ok) throw new Error(fit.error);
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const ftpRow = panel.getByRole('button', { name: /^FTP/ });
	await expect(ftpRow).toContainText('--');
	await openSettings(page, 'import');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'steady.fit',
		mimeType: 'application/octet-stream',
		buffer: Buffer.from(fit.value)
	});
	await expect(
		page.getByText(/FTP estimated from your rides: 1 entry updated, current FTP 238 W/)
	).toBeVisible();
	await expect(page.getByText('Done', { exact: true })).toBeVisible({
		timeout: 20000
	});
	// 95% of the 250 W 20-minute best, dated the first of the ride's month.
	await page.goto('/athlete');
	await ftpRow.click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	const fact = ftp.getByRole('definition');
	await expect(fact.nth(0)).toHaveText('238 W');
	await expect(fact.nth(1)).toHaveText('1 Mar 2025, estimated');
	await expect(ftp.locator('.past li')).toContainText('238 W (estimated)');
	await page.keyboard.press('Escape');
	await page.goto('/activities');
	await expect(page.getByRole('region', { name: 'Activities' }).getByRole('link')).toHaveCount(1);
	await expect(page.getByText(/without load/)).toHaveCount(0);
});

test('Athlete estimates threshold pace from runs and saves it only when chosen', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	await page.getByRole('radio', { name: 'Run' }).check();
	await expect(panel.getByRole('button', { name: /^Threshold pace/ })).toContainText('--');
	// Wait for the first load to finish so the database exists before seeding it.
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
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
	await page.getByRole('radio', { name: 'Run' }).check();

	await panel.getByRole('button', { name: /^Threshold pace/ }).click();
	const sheet = page.getByRole('dialog', { name: 'Threshold pace' });
	const tool = sheet.getByRole('group', { name: 'Estimate pace' });
	await tool.getByRole('button', { name: 'Estimate', exact: true }).click();
	await expect(tool.getByText(/4:10 min\/km · D′ 200 m/)).toBeVisible();
	await expect(sheet.getByLabel('Test run')).toContainText('8 Dec 2026 · 4:06 min/km');
	// Estimates are not history until the athlete saves one.
	await expect(sheet.getByRole('heading', { name: 'Earlier' })).toHaveCount(0);

	await tool.getByRole('button', { name: 'Save 4:10 min/km' }).click();
	await expect(sheet.getByRole('status').last()).toContainText(
		'Saved Run 4:10 min/km · 1 Dec 2026'
	);
	await expect(sheet.locator('.past li')).toContainText('4:10 min/km (estimated)');
});

test('Athlete estimates threshold heart rate from rides and saves it only when chosen', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const hrRow = panel.getByRole('button', { name: /^Threshold heart rate/ });
	await expect(hrRow).toContainText('--');
	// Wait for the first load to finish so the database exists before seeding it.
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		// Heart rate = 60 + 0.4 × watts on every steady stretch, so 172 bpm at a 280 W FTP.
		const ride = (watts: number[], best: number) => ({
			tss: null,
			loadMethod: 'none',
			hrCurve: [{ seconds: 1200, value: best }],
			hrPower: watts.map((w) => ({ watts: w, hr: 60 + 0.4 * w }))
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
			tx.objectStore('analysis.thresholds').put({
				id: 'ride:2026-10-01',
				sport: 'ride',
				effectiveFrom: Date.parse('2026-10-01T00:00:00Z'),
				ftp: 280,
				paceSeconds: null,
				hr: null,
				enteredAt: 0
			});
			const store = tx.objectStore('analysis.recordings');
			store.put({
				id: 'tempo',
				sport: 'ride',
				recordedAt: Date.parse('2026-12-01T07:00:00Z'),
				durationMinutes: 90,
				performance: ride([150, 180, 210, 240], 170)
			});
			store.put({
				id: 'threshold',
				sport: 'ride',
				recordedAt: Date.parse('2026-12-10T07:00:00Z'),
				durationMinutes: 75,
				performance: ride([160, 190, 220, 250], 176)
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	// The label's mark offers the suggestion in one tap; the sheet's Use only fills the form.
	await expect(
		panel.getByRole('button', { name: 'Use 172 bpm as your new threshold heart rate' })
	).toBeVisible();
	await hrRow.click();
	const sheet = page.getByRole('dialog', { name: 'Threshold heart rate' });
	await sheet.getByRole('button', { name: 'Use 172' }).click();
	const input = sheet.getByRole('textbox', { name: 'Threshold heart rate' });
	await expect(input).toHaveValue('172');
	await expect(input).toBeFocused();
	// Nothing is saved by using the suggestion.
	await expect(sheet.getByRole('heading', { name: 'Earlier' })).toHaveCount(0);
	await page.reload();

	await hrRow.click();
	const again = page.getByRole('dialog', { name: 'Threshold heart rate' });
	await expect(again.getByRole('textbox', { name: 'Threshold heart rate' })).toHaveValue('');

	const tool = again.getByRole('group', { name: 'Estimate threshold heart rate' });
	await tool.getByRole('button', { name: 'Estimate', exact: true }).click();
	await expect(tool.getByText(/172 bpm · 280 W · 8 stretches/)).toBeVisible();
	await expect(tool.getByText('167 bpm · 95% of 176 bpm · 10 Dec 2026')).toBeVisible();
	// Estimates are not history until the athlete saves one.
	await expect(again.getByRole('heading', { name: 'Earlier' })).toHaveCount(0);

	await tool.getByRole('button', { name: 'Save 172 bpm' }).click();
	await expect(again.getByRole('status').last()).toContainText('Saved Ride 172 bpm · 1 Dec 2026');
	await expect(again.locator('.past li')).toContainText('172 bpm (estimated)');
});

test('Athlete estimates run threshold heart rate at threshold pace', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
	await page.goto('/athlete');
	await page.getByRole('radio', { name: 'Run' }).check();
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const hrRow = panel.getByRole('button', { name: /^Threshold heart rate/ });
	await expect(hrRow).toContainText('--');
	// Wait for the first load to finish so the database exists before seeding it.
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		// Heart rate = 40 + 30 × hill-adjusted m/s, so 160 bpm at 4:10/km (4 m/s).
		const run = (speeds: number[]) => ({
			tss: null,
			loadMethod: 'none',
			hrSpeed: speeds.map((mps) => ({ mps, hr: 40 + 30 * mps }))
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
			tx.objectStore('analysis.thresholds').put({
				id: 'run:2026-10-01',
				sport: 'run',
				effectiveFrom: Date.parse('2026-10-01T00:00:00Z'),
				ftp: null,
				paceSeconds: 250,
				hr: null,
				enteredAt: 0
			});
			const store = tx.objectStore('analysis.recordings');
			store.put({
				id: 'easy',
				sport: 'run',
				recordedAt: Date.parse('2026-12-01T07:00:00Z'),
				durationMinutes: 60,
				performance: run([2.8, 3, 3.2, 3.4])
			});
			store.put({
				id: 'tempo',
				sport: 'run',
				recordedAt: Date.parse('2026-12-10T07:00:00Z'),
				durationMinutes: 50,
				performance: run([3, 3.3, 3.6, 3.8])
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await page.getByRole('radio', { name: 'Run' }).check();

	await hrRow.click();
	const sheet = page.getByRole('dialog', { name: 'Threshold heart rate' });
	const tool = sheet.getByRole('group', { name: 'Estimate threshold heart rate' });
	await tool.getByRole('button', { name: 'Estimate', exact: true }).click();
	await expect(tool.getByText(/160 bpm · 4:10 min\/km · 8 stretches/)).toBeVisible();
	await expect(
		tool.getByText('No 20 continuous minutes of heart rate in the last 90 days.')
	).toBeVisible();

	await tool.getByRole('button', { name: 'Save 160 bpm' }).click();
	await expect(sheet.getByRole('status').last()).toContainText('Saved Run 160 bpm · 1 Dec 2026');
	await expect(sheet.locator('.past li')).toContainText('160 bpm (estimated)');
});

test('Athlete flags a stale FTP, suggests one from recent rides and previews it before saving', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/athlete');
	// No threshold yet: every zone cell reads -- instead of a missing-value sentence.
	await expect(page.getByRole('region', { name: 'Training zones' })).toContainText('--');
	// Wait for the first load so the database exists before seeding it.
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
			tx.objectStore('analysis.thresholds').put({
				id: 'ride:2026-06-01',
				sport: 'ride',
				effectiveFrom: Date.parse('2026-06-01T00:00:00Z'),
				ftp: 280,
				paceSeconds: null,
				hr: 170,
				enteredAt: 0
			});
			tx.objectStore('analysis.recordings').put({
				id: 'hard-ride',
				sport: 'ride',
				recordedAt: Date.parse('2026-11-02T08:00:00Z'),
				durationMinutes: 60,
				performance: {
					tss: null,
					loadMethod: 'powerTSS',
					powerCurve: [{ seconds: 1200, value: 260 }]
				}
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();

	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const ftpRow = panel.getByRole('button', { name: /^FTP/ });
	await expect(ftpRow).toContainText('280 W');
	// The label's mark offers the suggestion in one tap; the sheet's fact card gives value and age.
	await expect(panel.getByRole('button', { name: 'Use 247 W as your new FTP' })).toBeVisible();
	await ftpRow.click();
	const sheet = page.getByRole('dialog', { name: 'FTP' });
	const fact = sheet.getByRole('definition');
	await expect(fact.nth(0)).toHaveText('280 W');
	await expect(fact.nth(1)).toHaveText('1 Jun 2026');
	await expect(sheet.getByText('Set 194 days ago')).toBeVisible();
	// 95% of the 260 W 20-minute best, lower than the FTP in effect: never saved by itself.
	await sheet.getByRole('button', { name: 'Use 247' }).click();
	const input = sheet.getByRole('textbox', { name: 'FTP' });
	await expect(input).toHaveValue('247');
	await expect(input).toBeFocused();
	await expect(sheet.getByLabel('From', { exact: true })).toHaveValue('2026-11-02');
	await expect(sheet.getByText('2 Nov 2026 →', { exact: true })).toBeVisible();
	await expect(sheet.getByText('Recalculates 1 Ride activity')).toBeVisible();
	await expect(sheet.getByText('Zones 280 W → 247 W')).toBeVisible();
	// Nothing is saved until the athlete saves.
	await expect(fact.nth(0)).toHaveText('280 W');

	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('status').last()).toContainText('Saved · 2 Nov 2026');
	await expect(fact.nth(1)).toHaveText('2 Nov 2026');
	await expect(sheet.getByRole('button', { name: /^Use / })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(
		page.getByRole('region', { name: 'Training zones' }).getByRole('table', {
			name: 'Bike zones'
		})
	).toBeVisible();
});

test('Athlete accepts a suggested FTP in one tap on its mark, without opening the sheet', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/athlete');
	// Wait for the first load so the database exists before seeding it.
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
			tx.objectStore('analysis.thresholds').put({
				id: 'ride:2026-06-01',
				sport: 'ride',
				effectiveFrom: Date.parse('2026-06-01T00:00:00Z'),
				ftp: 280,
				paceSeconds: null,
				hr: null,
				enteredAt: 0
			});
			// 95% of the 260 W 20-minute best is 247 W, more than 2% under the saved 280 W.
			tx.objectStore('analysis.recordings').put({
				id: 'hard-ride',
				sport: 'ride',
				recordedAt: Date.parse('2026-11-02T08:00:00Z'),
				durationMinutes: 60,
				performance: {
					tss: null,
					loadMethod: 'powerTSS',
					powerCurve: [{ seconds: 1200, value: 260 }]
				}
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();

	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const ftpRow = panel.getByRole('button', { name: /^FTP/ });
	await expect(ftpRow).toContainText('280 W');
	const mark = panel.getByRole('button', { name: 'Use 247 W as your new FTP' });
	await expect(mark).toBeVisible();
	await mark.click();
	// The tap saves the suggestion as the sheet's Use and Save would, and no editor opens.
	await expect(
		page.getByRole('status').filter({ hasText: 'Saved FTP 247 W from 2 Nov 2026' })
	).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(ftpRow).toContainText('247 W');
	// The suggestion is the value in effect now, so its mark is gone.
	await expect(panel.getByRole('button', { name: /^Use / })).toHaveCount(0);
	// The saved entry keeps the suggestion's date and survives a reload.
	await page.reload();
	await expect(ftpRow).toContainText('247 W');
	await ftpRow.click();
	const sheet = page.getByRole('dialog', { name: 'FTP' });
	const fact = sheet.getByRole('definition');
	await expect(fact.nth(0)).toHaveText('247 W');
	await expect(fact.nth(1)).toHaveText('2 Nov 2026');
});

test('an imported activity is analyzed in the background and its page reads the stored result', async ({
	page
}) => {
	const panel = await openSettings(page, 'import');
	const fit = await readFile('src/lib/formats/__fixtures__/ride.fit');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'morning_ride.fit',
		mimeType: 'application/octet-stream',
		buffer: fit
	});
	await expect(panel.getByText('1 imported')).toBeVisible();
	// The map behind the panel follows the background analysis.
	await expect(page.getByRole('link', { name: /^Analysis/ })).toContainText('Done');
	await page.getByRole('link', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(/\/activities/);
	await page
		.getByRole('region', { name: 'Activities', exact: true })
		.getByRole('link')
		.first()
		.click();
	await page.getByRole('button', { name: 'Charts and tables' }).click();
	const charts = page.getByRole('dialog', { name: 'Charts and tables' });
	await expect(charts.getByRole('heading', { name: 'Power curve' })).toBeVisible();
	// The 1 s best effort exists only after the worker analyzed the stored samples.
	await expect(charts).toContainText('180 W');
	await expect(page.getByText('Analysis pending')).toHaveCount(0);
});

test('Athlete shows heart rate, power and pace zones from the thresholds in effect today', async ({
	page
}) => {
	await page.goto('/athlete');
	const zones = page.getByRole('region', { name: 'Training zones' });
	// One table: watts and heart rate together; a missing threshold reads -- in its column.
	const bike = zones.getByRole('table', { name: 'Bike zones' });
	await expect(bike).toBeVisible();
	await expect(bike.getByRole('cell').first()).toHaveText('--');

	// Thresholds are entered in their sheets; the table follows each save.
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	await panel.getByRole('button', { name: /^FTP/ }).click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	await ftp.getByRole('textbox', { name: 'FTP' }).fill('250');
	await ftp.getByLabel('From', { exact: true }).fill('2026-01-05');
	await ftp.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(ftp.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	await panel.getByRole('button', { name: /^Threshold heart rate/ }).click();
	const hr = page.getByRole('dialog', { name: 'Threshold heart rate' });
	await hr.getByRole('textbox', { name: 'Threshold heart rate' }).fill('170');
	await hr.getByLabel('From', { exact: true }).fill('2026-01-05');
	await hr.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(hr.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	// Ranges without units; an open end reads < or >.
	await expect(bike.getByRole('row', { name: /^Hard/ })).toContainText('226–262');
	await expect(bike.getByRole('row', { name: /^Sprint/ })).toContainText('> 376');
	await expect(bike.getByRole('row', { name: /^Very easy/ })).toContainText('< 137');
	await expect(bike.getByRole('row', { name: /^Very hard/ })).toContainText('170–174');

	await page.getByRole('radio', { name: 'Run' }).check();
	const run = zones.getByRole('table', { name: 'Run zones' });
	await expect(run).toBeVisible();
	// Pace is missing for the run: -- in its column, the heart column stays.
	await expect(run.getByRole('row', { name: /^Hard/ })).toContainText('--');
	await panel.getByRole('button', { name: /^Threshold pace/ }).click();
	const pace = page.getByRole('dialog', { name: 'Threshold pace' });
	await pace.getByRole('textbox', { name: 'Threshold pace' }).fill('4:30');
	await pace.getByLabel('From', { exact: true }).fill('2026-01-05');
	await pace.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(pace.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	// Pace reads fastest to slowest; slower is > and faster is <.
	await expect(run.getByRole('row', { name: /^Very easy/ })).toContainText('> 5:48');
	await expect(run.getByRole('row', { name: /^Hard/ })).toContainText('4:30–4:46');
	// The run has no threshold heart rate yet: -- in the heart column.
	await expect(run.getByRole('row', { name: /^Very hard/ })).toContainText('--');
});

test('Athlete fitness, fatigue and form count every sport’s load on each sport', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/athlete');
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	// Rides only, with their stored load scores.
	const now = Date.now();
	await page.evaluate(
		async (rows) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction('analysis.recordings', 'readwrite');
				for (const row of rows) tx.objectStore('analysis.recordings').put(row);
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		},
		[
			{ id: 'r0', sport: 'ride', recordedAt: now - 40 * 86_400_000, durationMinutes: 30, tss: 30 },
			{ id: 'r1', sport: 'ride', recordedAt: now - 2 * 86_400_000, durationMinutes: 60, tss: 60 },
			{ id: 'r2', sport: 'ride', recordedAt: now - 86_400_000, durationMinutes: 90, tss: 90 }
		]
	);
	await page.reload();
	// The words count every sport's load and stay the same when the sport switch changes.
	const says = page.locator('.says');
	await expect(says.locator('h1')).not.toHaveText(/No load yet/);
	const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
	const today = normalize(await says.innerText());
	await expect(page.getByRole('region', { name: 'Training zones' })).toContainText(
		'Not medical advice'
	);
	// Run shows the same words: the rides' fatigue carries into the next run.
	await page.getByRole('radio', { name: 'Run' }).check();
	expect(normalize(await says.innerText())).toBe(today);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

/** Fourteen months of daily load, so the page has a year of form. */
async function seedYear(page: Page) {
	await page.goto('/athlete');
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			for (let i = 0; i < 420; i++)
				tx.objectStore('analysis.recordings').put({
					id: `r${i}`,
					sport: 'ride',
					recordedAt: Date.now() - i * 86_400_000,
					durationMinutes: 60,
					tss: 50 + (i % 60)
				});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await expect(
		page.getByRole('region', { name: 'Training thresholds' }).getByRole('button').first()
	).toBeVisible();
}

for (const [name, size] of [
	['a small phone', { width: 360, height: 640 }],
	['a phone', { width: 360, height: 740 }],
	['a tall phone', { width: 390, height: 844 }],
	['a desktop', { width: 1440, height: 900 }]
] as const)
	test(`Your body keeps its picture and its three labels whole on ${name}`, async ({ page }) => {
		await page.setViewportSize(size);
		await seedYear(page);
		const artBox = (await page.locator('.art').boundingBox())!;
		const labels = page.getByRole('region', { name: 'Training thresholds' });
		// Each label is one box holding its value button and, when suggested, its mark button.
		const parts = await labels.locator('.part').all();
		await expect(parts).toHaveLength(3);
		const boxes: { x: number; y: number; width: number; height: number }[] = [];
		for (const part of parts) {
			const box = (await part.boundingBox())!;
			// At least 60px tall, inside the picture, and never over another label.
			expect(box.height).toBeGreaterThanOrEqual(60);
			expect(box.x).toBeGreaterThanOrEqual(artBox.x - 1);
			expect(box.y).toBeGreaterThanOrEqual(artBox.y - 1);
			expect(box.x + box.width).toBeLessThanOrEqual(artBox.x + artBox.width + 1);
			expect(box.y + box.height).toBeLessThanOrEqual(artBox.y + artBox.height + 1);
			for (const other of boxes)
				expect(
					box.x + box.width <= other.x ||
						other.x + other.width <= box.x ||
						box.y + box.height <= other.y ||
						other.y + other.height <= box.y
				).toBe(true);
			boxes.push(box);
		}
		// The heading never crosses the drawn figure's head: no line of it touches the head,
		// which sits at the top middle of the figure the room draws.
		const head = await page.evaluate(() => {
			let best: { left: number; right: number; top: number; height: number } | null = null;
			let k = 0;
			for (const g of document.querySelectorAll<SVGGElement>('.art g[transform]')) {
				const scale = /scale\(([\d.]+)\)/.exec(g.getAttribute('transform') ?? '')?.[1];
				const rect = g.getBoundingClientRect();
				if (scale && rect.height > 100 && (!best || rect.height > best.height)) {
					best = { left: rect.left, right: rect.right, top: rect.top, height: rect.height };
					k = Number(scale);
				}
			}
			if (!best) return null;
			const cx = (best.left + best.right) / 2;
			return {
				left: cx - 13 * k,
				right: cx + 13 * k,
				top: best.top - 2,
				bottom: best.top + 36 * k
			};
		});
		expect(head).not.toBeNull();
		const lines = await page.evaluate(() => {
			const h1 = document.querySelector('.says h1');
			if (!h1) return [];
			const range = document.createRange();
			range.selectNodeContents(h1);
			return [...range.getClientRects()].map((r) => ({
				left: r.left,
				right: r.right,
				top: r.top,
				bottom: r.bottom
			}));
		});
		for (const line of lines)
			expect(
				line.right <= head!.left ||
					head!.right <= line.left ||
					line.bottom <= head!.top ||
					head!.bottom <= line.top,
				`the heading crosses the figure's head: ${JSON.stringify(line)} against ${JSON.stringify(head)}`
			).toBe(true);
		// The zones table stands on the page, under the picture or beside it.
		await expect(
			page.getByRole('region', { name: 'Training zones' }).getByRole('table')
		).toBeVisible();
	});

test('Athlete sheets keep unsaved values on a tap inside, step from the value in effect and return focus', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const row = panel.getByRole('button', { name: /^Weight/ });
	const sheet = page.getByRole('dialog', { name: 'Body weight' });
	const kg = sheet.getByRole('textbox', { name: 'Body weight' });
	await page.getByRole('radio', { name: 'Run' }).check();
	await row.click();
	// Nothing to step from yet, so the buttons invent no value.
	await expect(sheet.getByRole('button', { name: 'More' })).toBeDisabled();
	await kg.fill('72.5');
	const { x, y } = (await sheet.boundingBox())!;
	await page.mouse.click(x + 6, y + 40);
	await expect(kg).toHaveValue('72.5');
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('status')).toContainText('Saved');
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(row).toBeFocused();

	// Weight belongs to the athlete: on Ride the same entry is there to correct.
	await page.getByRole('radio', { name: 'Ride' }).check();
	await row.click();
	await expect(kg).toHaveValue('72.5');
	await sheet.getByRole('button', { name: 'Less' }).click();
	await expect(kg).toHaveValue('72.4');
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.locator('.past li')).toHaveCount(1);
	await expect(sheet.locator('.past li')).toContainText('72.4 kg');
	// An earlier weight stays on the dial with its date, so saving twice changes nothing.
	await kg.fill('74');
	await sheet.getByLabel('From', { exact: true }).fill('2026-01-05');
	for (let saves = 0; saves < 2; saves++) {
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(sheet.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	}
	await expect(kg).toHaveValue('74');
	await expect(sheet.locator('.past li')).toHaveCount(2);
	await expect(sheet.locator('.past li').last()).toContainText('74.0 kg');
	await page.mouse.click(180, 5);
	await expect(sheet).toBeHidden();
	await expect(row).toContainText('72.4 kg');
	await expect(row).toBeFocused();

	// From a label into its sheet and out again: focus is back on the label, not lost.
	const ftpLabel = panel.getByRole('button', { name: /^FTP/ });
	await ftpLabel.click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	await ftp.getByRole('textbox', { name: 'FTP' }).fill('250');
	await ftp.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(ftp.getByRole('status')).toContainText('Saved');
	await page.keyboard.press('Escape');
	await expect(ftp).toBeHidden();
	await expect(ftpLabel).toBeFocused();
});

test('a new athlete sees -- on every label and in every zone cell', async ({ page }) => {
	await page.goto('/athlete');
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	for (const name of [/^FTP/, /^Threshold heart rate/, /^Weight/]) {
		await expect(panel.getByRole('button', { name })).toContainText('--');
	}
	const zones = page.getByRole('region', { name: 'Training zones' });
	for (const cell of await zones.getByRole('cell').all()) await expect(cell).toHaveText('--');
});

test('each label opens its sheet and gets the focus back', async ({ page }) => {
	await page.goto('/athlete');
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	for (const [name, dialog] of [
		[/^FTP/, 'FTP'],
		[/^Threshold heart rate/, 'Threshold heart rate'],
		[/^Weight/, 'Body weight']
	] as const) {
		const label = panel.getByRole('button', { name });
		await label.click();
		const sheet = page.getByRole('dialog', { name: dialog });
		await expect(sheet).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
		await expect(label).toBeFocused();
	}
});

test('the figure switch survives a reload and changes no value', async ({ page }) => {
	await page.goto('/athlete');
	await expect(page.getByRole('heading', { name: 'No load yet' })).toBeVisible();
	// The man is the first-use figure; enter a value so a change would show.
	await expect(page.getByRole('radio', { name: 'Man', exact: true })).toBeChecked();
	const panel = page.getByRole('region', { name: 'Training thresholds' });
	const ftpLabel = panel.getByRole('button', { name: /^FTP/ });
	await ftpLabel.click();
	const ftp = page.getByRole('dialog', { name: 'FTP' });
	await ftp.getByRole('textbox', { name: 'FTP' }).fill('250');
	await ftp.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(ftp.getByRole('status')).toContainText('Saved');
	await page.keyboard.press('Escape');
	await expect(ftpLabel).toContainText('250 W');

	await page.getByRole('radio', { name: 'Woman', exact: true }).check();
	await expect(ftpLabel).toContainText('250 W');
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Woman', exact: true })).toBeChecked();
	await expect(ftpLabel).toContainText('250 W');
});

test('a run stored by an earlier version, one reading every 4 s, is analyzed again by pace and moving time', async ({
	page
}) => {
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	const start = Date.UTC(2026, 5, 10, 8);
	// Half an hour at 4 m/s on the level, with a ten-minute stop halfway.
	const points = Array.from({ length: 451 }, (_, i) => ({
		at: start + i * 4000 + (i > 225 ? 600_000 : 0),
		lat: 51,
		lng: 4 + (i * 16) / 69_980,
		elevation: 20,
		accuracy: null,
		speedMps: 4,
		paused: false,
		grade: null
	}));
	await seedTracks(page, [{ id: 'run-track', sport: 'run', points }]);
	await page.evaluate(
		async ({ start, points }) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const tx = db.transaction(
				['analysis.recordings', 'analysis.samples', 'analysis.jobs'],
				'readwrite'
			);
			tx.objectStore('analysis.recordings').put({
				id: 'old-run',
				sport: 'run',
				recordedAt: start,
				durationMinutes: 40,
				trackId: 'run-track',
				thresholds: { paceSeconds: 250, hr: 160 },
				tss: 9.6,
				loadMethod: 'hrTSS'
			});
			tx.objectStore('analysis.samples').put({
				id: 'old-run',
				samples: points.map(({ at, speedMps }) => ({
					at,
					speedMps,
					power: null,
					grade: null,
					hr: 140,
					cadence: 170
				}))
			});
			tx.objectStore('analysis.jobs').put({
				id: 'performance:old-run',
				kind: 'performance',
				targetId: 'old-run',
				state: 'done',
				version: 4,
				attempts: 0,
				lastError: null,
				updatedAt: start
			});
			await new Promise<void>((resolve, reject) => {
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		},
		{ start, points }
	);
	await page.reload();
	const stored = () =>
		page.evaluate(async () => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const request = db
				.transaction('analysis.recordings')
				.objectStore('analysis.recordings')
				.get('old-run');
			const row = await new Promise<{
				tss: number;
				loadMethod: string;
				summary?: { movingSeconds: number; elevationGainM: number };
			}>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			db.close();
			return {
				tss: Math.round(row.tss),
				method: row.loadMethod,
				moving: row.summary?.movingSeconds,
				climbed: row.summary?.elevationGainM
			};
		});
	// Thirty minutes at threshold pace: 50 points, and the stop is no moving time.
	await expect
		.poll(stored, { timeout: 15_000 })
		.toEqual({ tss: 50, method: 'rTSS', moving: 1796, climbed: 0 });
});

test('rides scored by an earlier version get their heart rate load from resting and maximum heart rate', async ({
	page
}) => {
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const tx = db.transaction(
			['analysis.recordings', 'analysis.samples', 'analysis.jobs', 'analysis.morning'],
			'readwrite'
		);
		const start = Date.now() - 20 * 86_400_000;
		for (const [index, peak] of [184, 186].entries()) {
			const id = `easy-${index}`;
			const recordedAt = start + index * 86_400_000;
			tx.objectStore('analysis.recordings').put({
				id,
				name: `Easy ${index}`,
				sport: 'ride',
				recordedAt,
				durationMinutes: 60,
				thresholds: { hr: 165 },
				tss: 63,
				loadMethod: 'hrTSS'
			});
			tx.objectStore('analysis.samples').put({
				id,
				samples: Array.from({ length: 3600 }, (_, i) => ({
					at: i * 1000,
					power: null,
					speedMps: null,
					grade: null,
					hr: i < 60 ? peak : 130,
					cadence: null
				}))
			});
			tx.objectStore('analysis.jobs').put({
				id: `performance:${id}`,
				kind: 'performance',
				targetId: id,
				state: 'done',
				version: 5,
				attempts: 0,
				lastError: null,
				updatedAt: start
			});
		}
		for (let day = 1; day <= 10; day++)
			tx.objectStore('analysis.morning').put({
				id: new Date(start + day * 86_400_000).toISOString().slice(0, 10),
				source: 'intervals.icu',
				at: start,
				restingHr: 50,
				hrv: null,
				sleepSeconds: null,
				sleepScore: null
			});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const stored = () =>
		page.evaluate(async () => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const request = db
				.transaction('analysis.recordings')
				.objectStore('analysis.recordings')
				.getAll();
			const rows = await new Promise<
				{ tss: number; analysis?: { heartRange?: { resting: number; max: number } } }[]
			>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			db.close();
			return rows.map((row) => [Math.round(row.tss), row.analysis?.heartRange]);
		});
	// 130 bpm for an hour: 63 points from threshold heart rate alone, 44 from the reserve.
	const range = { resting: 50, max: 184 };
	await expect.poll(stored, { timeout: 15_000 }).toEqual([
		[44, range],
		[44, range]
	]);
	await page.goto('/activity/easy-0');
	await page.getByRole('button', { name: 'How this is calculated' }).click();
	await expect(page.getByText('50 and 184 bpm')).toBeVisible();
});
