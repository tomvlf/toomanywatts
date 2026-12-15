// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Write rows into tmw stores after the app has opened (and so migrated) the database. */
async function seed(page: Page, rows: Record<string, readonly Record<string, unknown>[]>) {
	await page.evaluate(async (stores) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(Object.keys(stores), 'readwrite');
			for (const [store, values] of Object.entries(stores))
				for (const value of values) tx.objectStore(store).put(value);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rows);
}

// Dates render in the viewer's locale and zone; pin both so the assertions are exact.
test.use({ locale: 'en-GB', timezoneId: 'Europe/Brussels' });

const day = 86_400_000;
const at = (date: string) => Date.parse(`${date}T17:00:00Z`);

test('summary, time in zones, calculation notes and walking to the next activity', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/activity/ride-mid');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	await seed(page, {
		'analysis.thresholds': [
			{
				id: 'ride:2026-12-01',
				sport: 'ride',
				effectiveFrom: Date.parse('2026-12-01T00:00:00Z'),
				ftp: 250,
				paceSeconds: null,
				hr: null,
				enteredAt: Date.parse('2026-12-01T00:00:00Z')
			}
		],
		'analysis.recordings': [
			{ id: 'run-old', sport: 'run', recordedAt: at('2026-12-08'), durationMinutes: 30 },
			{
				id: 'ride-mid',
				sport: 'ride',
				recordedAt: at('2026-12-10'),
				durationMinutes: 61.25,
				tss: 47.83,
				loadMethod: 'powerTSS',
				zoneMinutesTotal: 60,
				z1z2Minutes: 30,
				z4plusMinutes: 18,
				z5plusMinutes: 5,
				sessionRpe: 6,
				performance: { tss: 47.83, loadMethod: 'powerTSS', decoupling: 3.24, eddington: 21 },
				analysis: {
					version: 1,
					analyzedAt: at('2026-12-10') + day,
					thresholdSource: 'history',
					thresholdEntryIds: ['ride:2026-12-01']
				}
			},
			{ id: 'ride-new', sport: 'ride', recordedAt: at('2026-12-12'), durationMinutes: 20 }
		]
	});
	await page.reload();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Ride, .*10 Dec 2026/);
	const summary = page.getByRole('definition');
	const strip = page.getByLabel('Activity summary');
	await expect(strip).toContainText('1:01:15');
	await expect(strip).toContainText('48 powerTSS');
	await expect(strip).toContainText('3.2%');
	await expect(strip).toContainText('6 / 10');
	await expect(summary.filter({ hasText: '3675 s' })).toHaveCount(0);

	// Time in zones: one table whose rows name the zone, the FTP range in watts and the time.
	const zones = page.getByRole('region', { name: 'Where the time went' });
	await expect(zones).toContainText('Most time in Z1-Z2 Recovery and endurance: 30:00 of 1:00:00');
	const rows = zones.locator('tbody tr');
	await expect(rows).toHaveCount(4);
	await expect(rows.nth(1)).toContainText('Z3 Tempo');
	await expect(rows.nth(1)).toContainText('76-90% FTP · 188-225 W');
	await expect(rows.nth(1)).toContainText('12:00');
	await zones.getByRole('button', { name: 'Time' }).click();
	await expect(zones.getByRole('columnheader', { name: 'Time' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);
	await zones.getByRole('button', { name: 'Time' }).click();
	await expect(rows.first()).toContainText('Z5+ VO2max and above');

	// Calculation notes name the FTP used and its dated source.
	await page.getByText('How this was calculated').click();
	await expect(page.getByText('250 W (Athlete history from 1 Dec 2026)')).toBeVisible();
	await expect(page.getByText(/powerTSS: power against FTP/)).toBeVisible();

	// Walking stays on this route but loads the newer activity.
	const walk = page.getByRole('navigation', { name: 'Other activities' });
	await expect(walk.getByRole('link', { name: /^Older: Run/ })).toBeVisible();
	await walk.getByRole('link', { name: /Newer: Ride/ }).click();
	await expect(page).toHaveURL(/\/activity\/ride-new$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/12 Dec 2026/);
	await expect(page.getByLabel('Activity summary')).toContainText('20:00');
	await expect(page.getByRole('navigation', { name: 'Other activities' })).not.toContainText(
		'Newer'
	);
});

test('a ride that followed a workout lists each step with its measured averages', async ({
	page
}) => {
	await page.goto('/activity/workout-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	const samples = Array.from({ length: 180 }, (_, i) => ({
		at: i * 1000,
		power: i < 60 ? 100 : i < 120 ? 210 : null,
		hr: 120 + Math.floor(i / 60) * 20,
		cadence: 90,
		speedMps: null,
		grade: null
	}));
	const targets = samples.map((_, i) => (i < 60 ? 100 : i < 120 ? 200 : 100));
	const steps = samples.map((_, i) => Math.min(2, Math.floor(i / 60)));
	const laps = [
		{ index: 0, startedAt: 0, seconds: 60, extendedBy: 0, status: 'completed' },
		{ index: 1, startedAt: 60, seconds: 60, extendedBy: 0, status: 'completed' },
		{ index: 2, startedAt: 120, seconds: 60, extendedBy: 0, status: 'unfinished' }
	];
	const workout = { workoutId: 'e2e-two-step', ftp: 200, laps, intensity: [{ at: 0, bias: 100 }] };
	await seed(page, {
		'workouts.items': [
			{
				id: 'e2e-two-step',
				name: 'Short threshold',
				sport: 'ride',
				steps: [
					{ minutes: 1, percent: 50 },
					{ minutes: 1, percent: 100 },
					{ minutes: 1, percent: 50 }
				]
			}
		],
		'analysis.recordings': [
			{ id: 'workout-ride', sport: 'ride', recordedAt: at('2026-12-10'), durationMinutes: 3 },
			{ id: 'older-ride', sport: 'ride', recordedAt: at('2026-12-01'), durationMinutes: 3 },
			{
				id: 'middle-ride',
				sport: 'ride',
				recordedAt: at('2026-12-05'),
				durationMinutes: 3
			}
		],
		'analysis.samples': [
			{ id: 'workout-ride', samples },
			{ id: 'older-ride', samples },
			{
				id: 'middle-ride',
				samples: samples.map((sample, i) => ({ ...sample, power: i < 120 ? 190 : null }))
			}
		],
		'riding.sessions': [
			{
				id: 'session-new',
				recordingId: 'workout-ride',
				mode: 'indoor',
				sport: 'ride',
				workout: { ...workout, targetWatts: targets, steps }
			},
			{
				id: 'session-old',
				recordingId: 'older-ride',
				mode: 'indoor',
				sport: 'ride',
				workout: { ...workout, targetWatts: targets }
			},
			{
				id: 'session-middle',
				recordingId: 'middle-ride',
				mode: 'indoor',
				sport: 'ride',
				workout: { ...workout, targetWatts: targets, steps }
			}
		]
	});
	await page.reload();

	const section = page.getByRole('region', { name: 'How the workout went' });
	await expect(section).toContainText('Short threshold: 2 of 3 steps completed.');
	const rows = section.locator('tbody tr');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('100 W');
	await expect(rows.nth(1)).toContainText('210 W');
	await expect(rows.nth(1)).toContainText('105%');
	await expect(rows.nth(1)).toContainText('140 bpm');
	await expect(rows.nth(1)).toContainText('1:00 at 200 W');
	// The cool-down measured no power: its average is missing, not zero.
	await expect(rows.nth(2)).toContainText('Unfinished');
	await expect(rows.nth(2).getByRole('cell').nth(2)).toHaveText('--');
	// Each step beside the same step of the newest earlier ride, which kept its steps.
	await expect(section.getByRole('columnheader', { name: 'Last time' })).toBeVisible();
	await expect(rows.nth(1).getByRole('cell').nth(3)).toHaveText('190 W');
	await expect(rows.nth(2).getByRole('cell').nth(3)).toHaveText('--');
	await expect(section.getByRole('link', { name: '5 Dec 2026' })).toHaveAttribute(
		'href',
		/\/activity\/middle-ride$/
	);
	const earlier = page.getByRole('region', { name: 'Same workout before' });
	await expect(earlier).toContainText('2 earlier rides of this workout saved on this device.');
	const earlierRows = earlier.locator('tbody tr');
	await expect(earlierRows).toHaveCount(3);
	await expect(earlierRows.nth(0)).toContainText('This ride');
	await expect(earlierRows.nth(1)).toContainText('Sat, 5 Dec 2026, 18:00');
	await expect(earlierRows.nth(1)).toContainText('3:00');
	await expect(earlierRows.nth(2).getByRole('cell').nth(1)).toHaveText('--');
	// Sorting by power puts the highest first and keeps the missing value last.
	await section.getByRole('button', { name: 'Power' }).click();
	await expect(rows.first()).toContainText('210 W');
	await expect(rows.last()).toContainText('Unfinished');

	// The timeline reads every channel at the crosshair, from the keyboard.
	const chart = page.getByRole('slider', { name: /Activity timeline/ });
	await chart.focus();
	await chart.press('Home');
	const readout = page.getByRole('region', { name: 'Through the activity' });
	await expect(readout).toContainText(
		'0:00 · Lap 1 · Power 100 W · Target 100 W · Heart rate 120 bpm · Cadence 90 rpm'
	);
	await chart.press('End');
	await expect(readout).toContainText(
		'2:59 · Lap 3 · Power -- · Target 100 W · Heart rate 160 bpm'
	);
	await expect(page.getByRole('region', { name: 'Splits' })).toHaveCount(0);

	// A ride saved before steps were kept still lists its laps, with averages as --.
	await page.goto('/activity/older-ride');
	const older = page.getByRole('region', { name: 'How the workout went' });
	await expect(older).toContainText('saved before the app kept which step each second belonged to');
	await expect(older.locator('tbody tr')).toHaveCount(3);
	await expect(older.locator('tbody tr').nth(1).getByRole('cell').nth(2)).toHaveText('--');
	// The first ride of a workout has nothing earlier to compare with.
	await expect(older.getByRole('columnheader', { name: 'Last time' })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Same workout before' })).toContainText(
		'This is the first ride of this workout saved on this device.'
	);
});

test('a free ride draws its timeline and lists splits, skipping a pause', async ({ page }) => {
	await page.goto('/activity/free-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	// Two minutes of riding, a three-minute stop, then one more minute without a power meter.
	const samples = [
		...Array.from({ length: 120 }, (_, i) => ({ at: i * 1000, power: 150 + (i >= 60 ? 50 : 0) })),
		...Array.from({ length: 60 }, (_, i) => ({ at: (300 + i) * 1000, power: null }))
	].map((sample) => ({ ...sample, hr: 130, cadence: null, speedMps: 8, grade: null }));
	await seed(page, {
		'analysis.recordings': [
			{
				id: 'free-ride',
				sport: 'ride',
				recordedAt: at('2026-12-10'),
				durationMinutes: 3,
				trackId: 'free-track',
				thresholds: { ftp: 200 },
				analysis: {
					version: 1,
					analyzedAt: at('2026-12-11'),
					thresholdSource: 'session',
					thresholdEntryIds: []
				}
			},
			{ id: 'summary-only', sport: 'ride', recordedAt: at('2026-12-09'), durationMinutes: 40 }
		],
		'analysis.samples': [{ id: 'free-ride', samples }],
		'outdoor.tracks': [
			{
				id: 'free-track',
				sport: 'ride',
				points: samples.map((sample, i) => ({
					lat: 50.85 + i / 10_000,
					lng: 4.35,
					at: sample.at,
					elevation: 100 + i / 10,
					accuracy: 5,
					speedMps: 8,
					paused: false,
					grade: null
				}))
			}
		]
	});
	await page.reload();

	const timeline = page.getByRole('region', { name: 'Through the activity' });
	await expect(timeline.getByLabel('Chart lines')).toHaveText(
		/Power\s+Heart rate\s+Speed\s+Elevation/
	);
	const chart = page.getByRole('slider', { name: /Activity timeline, 6:00 long/ });
	await chart.focus();
	await chart.press('Home');
	await chart.press('Shift+ArrowRight');
	await expect(timeline).toContainText(
		'0:18 · Power 150 W · Heart rate 130 bpm · Speed 28.8 km/h · Elevation 102 m'
	);
	// The map follows the crosshair with one dot.
	const map = page.getByRole('region', { name: 'Where' });
	await expect(map.locator('.tmw-position-dot')).toHaveCount(1);

	// Enter at two points selects a span; the worker summarizes it.
	await chart.press('Home');
	await chart.press('Enter');
	await expect(timeline).toContainText('Span starts at 0:00');
	await chart.press('Shift+ArrowRight');
	await chart.press('Shift+ArrowRight');
	await chart.press('Enter');
	const span = page.getByLabel('Selected span');
	await expect(page.getByRole('heading', { name: 'Selected 0:00–0:37' })).toBeVisible();
	await expect(span).toContainText('Recorded 0:37');
	await expect(span).toContainText('Average power 150 W');
	await expect(span).toContainText('Normalized power 150 W');
	await timeline.getByRole('button', { name: 'Clear selection' }).click();
	await expect(span).toHaveCount(0);

	const splits = page.getByRole('region', { name: 'Splits' });
	await expect(splits).toContainText('Every 1 min of the session clock');
	const rows = splits.locator('tbody tr');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('0:00–1:00');
	await expect(rows.nth(1)).toContainText('200 W');
	await expect(rows.nth(2)).toContainText('5:00–6:00');
	await expect(rows.nth(2).getByRole('cell').nth(1)).toHaveText('--');
	await splits.getByRole('button', { name: 'Power', exact: true }).click();
	await expect(rows.first()).toContainText('200 W');
	await expect(rows.last()).toContainText('5:00–6:00');

	// Whole-activity numbers from the samples; no cadence sensor, so no cadence row.
	const measured = page.getByLabel('Measured over the whole activity');
	await expect(measured).toContainText('Average power 175 W');
	await expect(measured).toContainText('Max power 200 W');
	await expect(measured).toContainText('Work 21 kJ');
	await expect(measured).toContainText('Average heart rate 130 bpm');
	await expect(measured).toContainText('Max speed 28.8 km/h');
	await expect(measured).toContainText('Normalized power --');
	await expect(measured).not.toContainText('cadence');

	// Seven zones of the FTP the analysis used, computed from the samples.
	const zones = page.getByRole('region', { name: 'Where the time went' });
	await expect(zones.locator('tbody tr')).toHaveCount(7);
	await expect(zones.locator('tbody tr').nth(1)).toContainText('Z2 Endurance');
	await expect(zones.locator('tbody tr').nth(1)).toContainText('56-75% FTP · 111-150 W');
	await expect(zones.locator('tbody tr').nth(1)).toContainText('1:00');
	await expect(zones.locator('tbody tr').nth(3)).toContainText('Z4 Threshold');
	await expect(zones.locator('tbody tr').nth(3)).toContainText('1:00');
	await expect(zones.locator('tbody tr').nth(6)).toContainText('0:00');

	await page.goto('/activity/summary-only');
	await expect(page.getByText('This activity has no stored samples')).toBeVisible();
	await expect(page.getByRole('slider')).toHaveCount(0);
});

test('the power curve sits beside the best of the 42 days before', async ({ page }) => {
	await page.goto('/activity/curve-now');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	const curve = (efforts: [number, number][]) => ({
		tss: null,
		loadMethod: 'none',
		powerCurve: efforts.map(([seconds, value]) => ({ seconds, value }))
	});
	await seed(page, {
		'analysis.recordings': [
			{
				id: 'curve-now',
				sport: 'ride',
				recordedAt: at('2026-12-10'),
				durationMinutes: 60,
				performance: curve([
					[5, 900],
					[60, 400],
					[1200, 250]
				])
			},
			{
				id: 'curve-before',
				sport: 'ride',
				recordedAt: at('2026-12-01'),
				durationMinutes: 60,
				performance: curve([
					[5, 800],
					[60, 500]
				])
			},
			{
				id: 'curve-long-ago',
				sport: 'ride',
				recordedAt: at('2026-09-01'),
				durationMinutes: 60,
				performance: curve([[1200, 320]])
			}
		]
	});
	await page.reload();

	const section = page.getByRole('region', { name: 'Against your recent best' });
	await expect(section).toContainText('Higher than anything in the 42 days before at 5 s.');
	const rows = section.locator('tbody tr');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('800 W');
	await expect(rows.nth(0)).toContainText('113%');
	await expect(rows.nth(1)).toContainText('80%');
	// Nothing from the window at 20 min: the old ride is outside it.
	await expect(rows.nth(2).getByRole('cell').nth(1)).toHaveText('--');
	await section.getByRole('button', { name: '% of that best' }).click();
	await expect(rows.first()).toContainText('5 s');
	await expect(rows.last()).toContainText('20 min');
	await rows.nth(0).getByRole('link', { name: '1 Dec 2026' }).click();
	await expect(page).toHaveURL(/\/activity\/curve-before$/);
});

test('the customize drawer hides chart lines and adds the power views', async ({ page }) => {
	await page.goto('/activity/steady-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	// A minute at 300 W, then twenty at 200 W with heart rate 10 bpm higher in the second ten.
	const samples = Array.from({ length: 1260 }, (_, i) => ({
		at: i * 1000,
		power: i < 60 ? 300 : 200,
		hr: i < 60 ? 160 : i < 660 ? 140 : 150,
		cadence: null,
		speedMps: null,
		grade: null
	}));
	await seed(page, {
		'analysis.recordings': [
			{ id: 'steady-ride', sport: 'ride', recordedAt: at('2026-12-12'), durationMinutes: 21 }
		],
		'analysis.samples': [{ id: 'steady-ride', samples }]
	});
	await page.reload();

	const customize = page.getByRole('button', { name: 'Customize' });
	await customize.click();
	const drawer = page.getByRole('dialog', { name: 'Customize activity' });
	await expect(drawer).toBeVisible();
	await drawer.getByRole('checkbox', { name: 'Heart rate', exact: true }).uncheck();
	// The chart keeps at least one line.
	await expect(
		drawer.getByRole('checkbox', { name: 'Power (the chart keeps one line)' })
	).toBeDisabled();
	await drawer.getByRole('checkbox', { name: 'Power distribution' }).check();
	await drawer.getByRole('checkbox', { name: 'Heart rate against power' }).check();
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(drawer).toBeHidden();
	await expect(page.getByRole('button', { name: 'Customize (3)' })).toBeFocused();

	const chips = page.getByRole('list', { name: 'Active activity choices' });
	await expect(chips.getByRole('button')).toHaveText([
		'Hidden: Heart rate ×',
		'Showing: Power distribution ×',
		'Showing: Heart rate against power ×'
	]);
	const chart = page.getByRole('slider', { name: /Activity timeline/ });
	await chart.focus();
	await chart.press('Home');
	const readout = page.getByRole('region', { name: 'Through the activity' });
	await expect(readout).toContainText('Power 300 W');
	await expect(readout).not.toContainText('Heart rate');

	const histogram = page.getByRole('region', { name: 'Power distribution' });
	await expect(histogram).toContainText('Most time at 200-225 W: 20:00 of 21:00 with power.');
	await expect(histogram.locator('tbody tr')).toHaveCount(5);
	await expect(histogram.locator('tbody tr').nth(1)).toContainText('0:00');
	await histogram.getByRole('button', { name: 'Time' }).click();
	await expect(histogram.locator('tbody tr').first()).toContainText('95%');

	const heart = page.getByRole('region', { name: 'Heart rate against power' });
	await expect(heart).toContainText(
		'At the same power, heart rate averaged 10 bpm higher in the second half than in the first.'
	);
	const row = heart.locator('tbody tr').filter({ hasText: '200-225 W' });
	await expect(row.getByRole('cell')).toHaveText(['140 bpm', '150 bpm', '+10 bpm']);
	const sprint = heart.locator('tbody tr').filter({ hasText: '300-325 W' });
	await expect(sprint.getByRole('cell')).toHaveText(['160 bpm', '--', '--']);

	// Removing a chip undoes that choice; nothing is remembered for the next visit.
	await chips.getByRole('button', { name: 'Showing: Power distribution ×' }).click();
	await expect(histogram).toHaveCount(0);
	await chips.getByRole('button', { name: 'Hidden: Heart rate ×' }).click();
	await chart.press('Home');
	await expect(readout).toContainText('Heart rate 160 bpm');
	await page.getByRole('button', { name: 'Customize (1)' }).click();
	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Customize', exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Heart rate against power' })).toHaveCount(0);
});
