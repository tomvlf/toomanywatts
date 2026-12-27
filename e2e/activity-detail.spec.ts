// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { finishRide, saveRide, startRide, useSimulator } from './ride';
import { openSettings } from './settings-panel';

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

/** The denser charts and tables open from the bottom of the sheet. */
async function openTables(page: Page) {
	await page.getByRole('button', { name: 'Charts and tables' }).click();
	const tables = page.getByRole('dialog', { name: 'Charts and tables' });
	await expect(tables).toBeVisible();
	return tables;
}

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

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ride');
	await expect(page.getByText('Thu 10 Dec 2026, 18:00')).toBeVisible();
	const strip = page.getByLabel('Activity summary');
	await expect(strip).toContainText('1:01:15');
	await expect(strip).toContainText('48');
	// No power was measured: the average is missing, not zero.
	await expect(strip).toContainText('--');
	await expect(page.getByRole('definition').filter({ hasText: '3.2%' })).toHaveCount(1);
	const rating = page.getByRole('region', { name: 'How did it feel?' });
	await expect(rating.getByRole('button', { name: /^6, / })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('region', { name: 'Time in zones' })).toContainText('Endurance');

	// Time in zones: one table whose rows name the zone, the FTP range in watts and the time.
	await openTables(page);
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
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'How this is calculated' }).click();
	await expect(page.getByText('250 W (Athlete history from 1 Dec 2026)')).toBeVisible();
	await expect(page.getByText(/powerTSS: power against FTP/)).toBeVisible();
	await expect(page.getByText('On this device only')).toBeVisible();
	await page
		.getByRole('dialog', { name: 'How this is calculated' })
		.getByRole('button', { name: 'Close' })
		.click();

	// Walking stays on this route but loads the newer activity.
	const walk = page.getByRole('navigation', { name: 'Other activities' });
	await expect(walk.getByRole('link', { name: /^Older: Run/ })).toBeVisible();
	await walk.getByRole('link', { name: /Newer: Ride/ }).click();
	await expect(page).toHaveURL(/\/activity\/ride-new$/);
	await expect(page.getByText(/12 Dec 2026/)).toBeVisible();
	await expect(page.getByLabel('Activity summary')).toContainText('20:00');
	await expect(walk.getByRole('link', { name: /^Newer/ })).toHaveCount(0);
	await expect(walk.getByRole('button', { name: 'No newer activity' })).toBeDisabled();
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

	// The sheet lists the steps beside the last time; choosing one selects it in the readout.
	const intervals = page.getByRole('group', { name: 'Intervals' });
	await expect(intervals.getByRole('button')).toHaveCount(3);
	const interval = intervals.getByRole('button', { name: /^Interval 1/ });
	await expect(interval).toContainText('Target 200 W');
	await expect(interval).toContainText('+20 W');
	await interval.click();
	await expect(interval).toHaveAttribute('aria-pressed', 'true');
	const readout = page.getByRole('group', { name: 'Readings' });
	await expect(readout).toContainText('Interval 1');
	await expect(readout).toContainText('210 W');
	await page.keyboard.press('Escape');
	await expect(readout).toContainText('Whole ride');

	await openTables(page);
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
	await expect(earlierRows.nth(1)).toContainText('Sat 5 Dec 2026, 18:00');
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
	const through = page.getByRole('region', { name: 'Through the activity' });
	await expect(through).toContainText(
		'0:00 · Lap 1 · Power 100 W · Target 100 W · Heart rate 120 bpm · Cadence 90 rpm'
	);
	await chart.press('End');
	await expect(through).toContainText(
		'2:59 · Lap 3 · Power -- · Target 100 W · Heart rate 160 bpm'
	);
	await expect(page.getByRole('region', { name: 'Splits' })).toHaveCount(0);

	// A ride saved before steps were kept still lists its laps, with averages as --.
	await page.goto('/activity/older-ride');
	await openTables(page);
	const older = page.getByRole('region', { name: 'How the workout went' });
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

	// One line under the map reads any moment; the dot on the route follows it.
	const slide = page.getByRole('slider', { name: 'Elevation; slide to move along the ride' });
	await slide.focus();
	await slide.press('Home');
	await slide.press('PageUp');
	const moment = page.getByRole('group', { name: 'Readings' });
	await expect(moment).toContainText('150 W');
	await expect(moment).toContainText('130 bpm');
	await expect(moment).toContainText('101 m');
	await expect(page.locator('.map .dot')).toBeVisible();
	// Two marks select what lies between them, and the readout then averages it.
	await slide.press('Enter');
	await slide.press('PageUp');
	await slide.press('Enter');
	await expect(moment).toContainText(/0\.\d km to 0\.\d km/);
	await expect(page.locator('.map .dot')).toHaveCount(0);
	await moment.getByRole('button', { name: 'Clear' }).click();
	await expect(moment).toContainText('Whole ride');
	const colors = page.getByRole('group', { name: 'Color the route by' });
	await expect(colors.getByRole('button', { name: 'Gradient' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await colors.getByRole('button', { name: 'Speed' }).click();
	await expect(page.getByText('Fast', { exact: true })).toBeVisible();

	await openTables(page);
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
	// Enter at two points selects a span; the worker summarizes it.
	await chart.press('Home');
	await chart.press('Enter');
	await expect(timeline).toContainText('From 0:00…');
	await chart.press('Shift+ArrowRight');
	await chart.press('Shift+ArrowRight');
	await chart.press('Enter');
	const span = page.getByLabel('Selected span');
	await expect(page.getByRole('heading', { name: 'Selected 0:00–0:37' })).toBeVisible();
	await expect(span).toContainText('Recorded 0:37');
	await expect(span).toContainText('Average power 150 W');
	await expect(span).toContainText('Normalized power 150 W');
	await timeline.getByRole('button', { name: 'Clear', exact: true }).click();
	await expect(span).toHaveCount(0);

	const splits = page.getByRole('region', { name: 'Splits' });
	const rows = splits.locator('tbody tr');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('0:00–1:00');
	await expect(rows.nth(1)).toContainText('200 W');
	await expect(rows.nth(2)).toContainText('5:00–6:00');
	await expect(rows.nth(2).getByRole('cell').nth(1)).toHaveText('--');
	await splits.getByRole('button', { name: 'Power', exact: true }).click();
	await expect(rows.first()).toContainText('200 W');
	await expect(rows.last()).toContainText('5:00–6:00');

	// Seven zones of the FTP the analysis used, computed from the samples.
	const zones = page.getByRole('region', { name: 'Where the time went' });
	await expect(zones.locator('tbody tr')).toHaveCount(7);
	await expect(zones.locator('tbody tr').nth(1)).toContainText('Z2 Endurance');
	await expect(zones.locator('tbody tr').nth(1)).toContainText('56-75% FTP · 111-150 W');
	await expect(zones.locator('tbody tr').nth(1)).toContainText('1:00');
	await expect(zones.locator('tbody tr').nth(3)).toContainText('Z4 Threshold');
	await expect(zones.locator('tbody tr').nth(3)).toContainText('1:00');
	await expect(zones.locator('tbody tr').nth(6)).toContainText('0:00');

	// Whole-activity numbers from the samples; what no sensor measured stays --.
	await page.keyboard.press('Escape');
	const number = (name: string) =>
		page.locator('dl > div').filter({ has: page.getByText(name, { exact: true }) });
	await expect(number('Average power')).toContainText('175 W');
	await expect(number('Highest power')).toContainText('200 W');
	await expect(number('Work')).toContainText('21 kJ');
	await expect(number('Average heart rate')).toContainText('130 bpm');
	await expect(number('Top speed')).toContainText('28.8 km/h');
	await expect(number('Normalized power')).toContainText('--');
	await expect(number('Average cadence')).toContainText('--');

	await page.goto('/activity/summary-only');
	await expect(page.getByText('No samples', { exact: true })).toBeVisible();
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

	const efforts = page.getByRole('region', { name: 'Best efforts' });
	await expect(efforts).toContainText('+100 W, best');
	await expect(efforts).toContainText('80%');
	await openTables(page);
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

	await openTables(page);
	const customize = page.getByRole('button', { name: 'Customize' });
	await customize.click();
	const drawer = page.getByRole('dialog', { name: 'Customize activity' });
	await expect(drawer).toBeVisible();
	await drawer.getByRole('checkbox', { name: 'Heart rate', exact: true }).uncheck();
	// The chart keeps at least one line.
	await expect(drawer.getByRole('checkbox', { name: 'Power', exact: true })).toBeDisabled();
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
	await openTables(page);
	await expect(page.getByRole('button', { name: 'Customize', exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Heart rate against power' })).toHaveCount(0);
});

test('on a phone the sheet steps through three heights and rates in one tap', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/activity/short-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	await seed(page, {
		'analysis.recordings': [
			{ id: 'short-ride', sport: 'ride', recordedAt: at('2026-12-10'), durationMinutes: 10 }
		],
		'analysis.samples': [
			{
				id: 'short-ride',
				samples: Array.from({ length: 600 }, (_, i) => ({
					at: i * 1000,
					power: 180,
					hr: 130,
					cadence: 85,
					speedMps: null,
					grade: null
				}))
			}
		]
	});
	await page.reload();

	const grip = page.getByRole('button', { name: 'Resize the sheet' });
	await expect(page.getByRole('slider').first()).toBeVisible();
	/** Share of the page the sheet covers, once it stopped moving. */
	const covers = () =>
		grip.evaluate((el) => el.parentElement!.clientHeight / el.closest('.page')!.clientHeight);
	await expect.poll(covers).toBeLessThan(0.56);
	await grip.press('Enter');
	await expect.poll(covers).toBeCloseTo(0.62, 1);
	await expect.poll(covers).toBeGreaterThan(0.6);
	await grip.press('Enter');
	await expect.poll(covers).toBeGreaterThan(0.9);
	await expect(page.getByRole('heading', { name: 'All numbers' })).toBeVisible();

	const rating = page.getByRole('region', { name: 'How did it feel?' });
	await expect(rating).toContainText('Not rated');
	await rating.getByRole('button', { name: /^7, / }).click();
	await expect(rating).toContainText('7, very hard');
	await page.reload();
	await expect(rating).toContainText('7, very hard');
	// Tapping the same number again takes the rating back.
	await rating.getByRole('button', { name: /^7, / }).click();
	await expect(rating).toContainText('Not rated');

	// The page itself never scrolls sideways; only the sheet scrolls.
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('Delete activity asks first and removes the activity and its owned local data', async ({
	page
}) => {
	await page.goto('/activity/delete-me');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	const plan = {
		id: 'plan',
		goal: { id: 'goal', name: 'Fondo', date: '2027-03-01', priority: 'A' },
		startDate: '2026-12-07',
		generatedAt: at('2026-12-07'),
		revision: 2,
		phase: 'base',
		periodization: 'linear',
		availability: [{ weekday: 4, minutes: 60, sport: 'ride' }],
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
				id: 'week',
				startDate: '2026-12-07',
				endDate: '2026-12-13',
				phase: 'base',
				targetMinutes: 60,
				scheduledMinutes: 30,
				targetTss: null,
				scheduledTss: null,
				rampRate: 0.05,
				sessions: [
					{
						id: 'planned',
						date: '2026-12-10',
						status: 'completed',
						phase: 'base',
						workoutId: 'endurance',
						minutes: 30,
						intensity: 'easy',
						estimatedTss: null,
						appliedRules: [],
						completedBy: { recordingId: 'delete-me', match: 'same-day' }
					}
				],
				appliedRules: []
			}
		],
		workoutIds: ['endurance'],
		appliedRules: []
	};
	await seed(page, {
		'analysis.recordings': [
			{
				id: 'delete-me',
				sport: 'ride',
				trackId: 'delete-track',
				recordedAt: at('2026-12-10'),
				durationMinutes: 10
			},
			{ id: 'remaining', sport: 'ride', recordedAt: at('2026-12-11'), durationMinutes: 20 }
		],
		'analysis.samples': [{ id: 'delete-me', samples: [] }],
		'riding.sessions': [
			{ id: 'delete-session', recordingId: 'delete-me', mode: 'outdoor', sport: 'ride' }
		],
		'outdoor.tracks': [
			{
				id: 'delete-track',
				sport: 'ride',
				startedAt: at('2026-12-10'),
				status: 'saved',
				segments: []
			}
		],
		'analysis.jobs': [
			{ id: 'performance:delete-me' },
			{ id: 'terrain:delete-track' },
			{ id: 'named:delete-track' }
		],
		'analysis.climbs': [{ id: 'delete-climb', trackId: 'delete-track' }],
		'analysis.namedAttempts': [{ id: 'delete-attempt', trackId: 'delete-track' }],
		'coaching.plan': [plan],
		'workouts.items': [
			{ id: 'endurance', name: 'Endurance', sport: 'ride', steps: [{ minutes: 30, percent: 60 }] }
		]
	});
	await page.reload();
	await page.getByRole('button', { name: 'Delete activity' }).click();
	const dialog = page.getByRole('dialog', { name: 'Delete activity' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText('Coach will recalculate from the activities that remain.');
	await dialog.getByRole('button', { name: 'Keep activity' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/\/activity\/delete-me$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ride');

	await page.getByRole('button', { name: 'Delete activity' }).click();
	await dialog.getByRole('button', { name: 'Delete activity', exact: true }).click();
	await expect(page).toHaveURL(/\/activities$/);
	const remaining = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const read = async (store: string) =>
			new Promise<unknown[]>((resolve, reject) => {
				const request = db.transaction(store).objectStore(store).getAllKeys();
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		const result = {
			recordings: await read('analysis.recordings'),
			samples: await read('analysis.samples'),
			sessions: await read('riding.sessions'),
			tracks: await read('outdoor.tracks'),
			jobs: await read('analysis.jobs'),
			climbs: await read('analysis.climbs'),
			attempts: await read('analysis.namedAttempts')
		};
		db.close();
		return result;
	});
	expect(remaining.recordings).toEqual(['remaining']);
	expect(remaining.samples).toEqual([]);
	expect(remaining.sessions).toEqual([]);
	expect(remaining.tracks).toEqual([]);
	expect(remaining.climbs).toEqual([]);
	expect(remaining.attempts).toEqual([]);
	expect(remaining.jobs).not.toContain('performance:delete-me');
	expect(remaining.jobs).not.toContain('terrain:delete-track');
	expect(remaining.jobs).not.toContain('named:delete-track');
	const coachState = () =>
		page.evaluate(async () => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const request = <T>(make: () => IDBRequest<T>) =>
				new Promise<T>((resolve, reject) => {
					const call = make();
					call.onsuccess = () => resolve(call.result);
					call.onerror = () => reject(call.error);
				});
			const tx = db.transaction(['coaching.plan', 'coaching.audit']);
			const saved = await request(() => tx.objectStore('coaching.plan').get('plan'));
			const audit = await request(() => tx.objectStore('coaching.audit').getAll());
			db.close();
			return {
				plan: saved,
				rules: audit.flatMap(
					(entry) => entry.appliedRules?.map((rule: { id: string }) => rule.id) ?? []
				)
			};
		});
	await expect.poll(async () => (await coachState()).rules).toContain('activity-deleted');
	await expect.poll(async () => (await coachState()).rules).toContain('evidence-refreshed');
	const coached = await coachState();
	expect(coached.plan.weeks[0].sessions[0].status).toBe('planned');
	expect(coached.plan.weeks[0].sessions[0].completedBy).toBeUndefined();
});

test('Start on an outside ride rides the same road on the trainer', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/activity/hilly');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	const start = at('2026-12-06');
	const points = Array.from({ length: 300 }, (_, i) => ({
		lat: 50.8 + i * 0.00009,
		lng: 3.6,
		at: start + i * 1000,
		elevation: 40 + i * 0.5,
		accuracy: 5,
		speedMps: 10,
		paused: false,
		grade: null
	}));
	await seed(page, {
		'outdoor.tracks': [
			{ id: 'track-h', sport: 'ride', startedAt: start, status: 'saved', segments: [{ points }] }
		],
		'analysis.recordings': [
			{
				id: 'hilly',
				name: 'Sunday loop',
				sport: 'ride',
				trackId: 'track-h',
				recordedAt: start,
				durationMinutes: 5
			},
			// The same road from a file that held no measurements beside the GPS track.
			{ id: 'bare', sport: 'ride', trackId: 'track-h', recordedAt: start, durationMinutes: 5 }
		],
		'analysis.samples': [
			{
				id: 'hilly',
				samples: points.map(({ at: second, speedMps }) => ({
					at: second,
					power: 180,
					hr: 130,
					cadence: 85,
					speedMps,
					grade: null
				}))
			}
		]
	});
	await page.reload();
	const button = page.getByRole('button', { name: 'Start', exact: true });
	await expect(button).toBeVisible();
	const box = await button.boundingBox();
	expect(box?.height).toBe(44);
	expect(box?.width).toBeLessThan(200);
	// Half open the sheet shows the button; the smallest phone has room for it once fully open.
	const grip = page.getByRole('button', { name: 'Resize the sheet' });
	await grip.press('Enter');
	await expect(button).toBeInViewport({ ratio: 1 });
	await page.setViewportSize({ width: 360, height: 640 });
	await grip.press('Enter');
	await expect(button).toBeInViewport({ ratio: 1 });
	await button.click();

	await expect(page).toHaveURL(/\/player$/);
	await useSimulator(page);
	await startRide(page, 'Sunday loop');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await finishRide(page);
	await saveRide(page);
	await expect(page.getByText('Indoor on Sunday loop')).toBeVisible();
	// The indoor ride has no GPS of its own; Start on it means the same road once more.
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Start Sunday loop' })).toBeVisible();

	// The road needs only the GPS track; without a name the ride is known by its day.
	await page.goto('/activity/bare');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Start Ride, 6 Dec 2026' })).toBeVisible();
});

/** A 1x1 transparent PNG stands in for every OpenStreetMap tile: no real network. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

test('the activity map draws OSM tiles only when the athlete opted in', async ({
	page,
	context
}) => {
	const tileHost = 'https://tile.openstreetmap.org';
	const addresses: string[] = [];
	let tileHostUp = true;
	await context.route(`${tileHost}/**`, (route) => {
		const url = route.request().url();
		addresses.push(url);
		if (!tileHostUp) return route.abort('internetdisconnected');
		return route.fulfill({
			status: 200,
			contentType: 'image/png',
			headers: { 'access-control-allow-origin': '*' },
			body: PNG
		});
	});

	await page.goto('/activity/osm-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	// Two minutes of samples and a matching GPS track, as in the free-ride test.
	const samples = Array.from({ length: 120 }, (_, i) => ({
		at: i * 1000,
		power: 150,
		hr: 130,
		cadence: null,
		speedMps: 8,
		grade: null
	}));
	await seed(page, {
		'analysis.recordings': [
			{
				id: 'osm-ride',
				sport: 'ride',
				recordedAt: at('2026-12-10'),
				durationMinutes: 2,
				trackId: 'osm-track'
			}
		],
		'analysis.samples': [{ id: 'osm-ride', samples }],
		'outdoor.tracks': [
			{
				id: 'osm-track',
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

	// Setting off (the default): the map draws the land, no tile request, no credit.
	await expect(page.locator('.map')).toBeVisible();
	await expect(page.locator('.map')).toHaveAttribute('data-tiles', '0');
	await expect(page.locator('p.credit')).toHaveCount(0);
	expect(addresses).toHaveLength(0);

	// Opt in in Settings, then come back.
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').check();
	await expect(page.getByText('Tiles on')).toBeVisible();
	await page.goto('/activity/osm-ride');

	// Tiles load: the data-tiles attribute rises above 0, every address is a z/x/y.png,
	// and the credit link points at the OSM copyright page.
	await expect.poll(() => page.locator('.map').getAttribute('data-tiles')).not.toBe('0');
	await expect(page.locator('p.credit a')).toHaveAttribute(
		'href',
		'https://www.openstreetmap.org/copyright'
	);
	expect(addresses.length).toBeGreaterThan(0);
	for (const url of addresses) {
		expect(url).toMatch(/\/\d+\/\d+\/\d+\.png$/);
	}

	// Sliding along the chart adds no new tile requests.
	const slide = page.getByRole('slider', { name: /slide to move along/ });
	await slide.focus();
	const before = addresses.length;
	await slide.press('Home');
	await slide.press('ArrowRight');
	await slide.press('ArrowRight');
	expect(addresses.length).toBe(before);

	// The tile host goes down: the credit says so, the route still reads.
	tileHostUp = false;
	await page.reload();
	await expect(page.getByText('Tiles unavailable')).toBeVisible();
	// The route still draws: the cursor dot appears when sliding.
	await slide.focus();
	await slide.press('Home');
	await expect(page.locator('.map .dot')).toBeVisible();

	// A phone viewport works too.
	await page.setViewportSize({ width: 390, height: 844 });
	tileHostUp = true;
	await page.reload();
	await expect.poll(() => page.locator('.map').getAttribute('data-tiles')).not.toBe('0');
	await expect(page.locator('p.credit')).toBeVisible();
});
