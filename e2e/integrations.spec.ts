// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page, type Request } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { startRide, useSimulator } from './ride';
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

/** Today in this machine's zone, which the browser shares. */
const localToday = () => {
	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** The local day `n` days before today, as `YYYY-MM-DD`. */
const daysAgo = (n: number) => {
	const date = new Date();
	date.setDate(date.getDate() - n);
	const pad = (v: number) => String(v).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, accept, content-type',
	'access-control-allow-methods': 'GET, POST, PUT, DELETE'
};

/** A stand-in for intervals.icu that records every request the app makes. */
async function fakeIntervals(
	page: Page,
	history: Record<string, unknown>[] = [],
	initialEvents: Record<string, unknown>[] = [
		{
			id: 501,
			start_date_local: `${localToday()}T00:00:00`,
			name: 'Sweet spot 3x12',
			type: 'Ride',
			moving_time: 4500,
			icu_training_load: 85
		}
	]
) {
	const sent: Request[] = [];
	// The calendar is stateful: a bulk upsert writes by external_id, a bulk delete removes rows.
	const events = [...initialEvents];
	const files: Record<string, Buffer> = {
		r1: await readFile('src/lib/formats/__fixtures__/ride.fit'),
		s1: await readFile('src/lib/formats/__fixtures__/pool-swim.fit')
	};
	await page.route('https://intervals.icu/**', async (route) => {
		const request = route.request();
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		sent.push(request);
		const url = new URL(request.url());
		if (request.headers().authorization !== `Basic ${btoa('API_KEY:test-key-9876')}`)
			return route.fulfill({ status: 401, headers: cors, json: {} });
		if (url.pathname === '/api/v1/athlete/0')
			return route.fulfill({ headers: cors, json: { id: 'i77', name: 'Test Rider' } });
		if (url.pathname === '/api/v1/athlete/i77/activities' && request.method() === 'GET') {
			const oldest = url.searchParams.get('oldest')!;
			const newest = url.searchParams.get('newest')!.slice(0, 10);
			const listed = history.filter((row) => {
				const day = String(row.start_date_local).slice(0, 10);
				return day >= oldest && day <= newest;
			});
			return route.fulfill({ headers: cors, json: listed });
		}
		if (url.pathname === '/api/v1/athlete/i77/events' && request.method() === 'GET') {
			// Like the real API, a category query returns only that category; rows without a
			// category are WORKOUT events.
			const category = url.searchParams.get('category') ?? 'WORKOUT';
			const listed = events.filter((row) => (row.category ?? 'WORKOUT') === category);
			return route.fulfill({ headers: cors, json: listed });
		}
		if (url.pathname === '/api/v1/athlete/i77/events/bulk' && request.method() === 'POST') {
			const body = request.postDataJSON() as Record<string, unknown>[];
			for (const event of body) {
				const index = events.findIndex((row) => row.external_id === event.external_id);
				if (index >= 0) events[index] = { ...events[index], ...event };
				else events.push({ id: 1000 + events.length, ...event });
			}
			return route.fulfill({ headers: cors, json: events });
		}
		if (url.pathname === '/api/v1/athlete/i77/events/bulk-delete' && request.method() === 'PUT') {
			const body = request.postDataJSON() as { id: number }[];
			for (const doomed of body) {
				const index = events.findIndex((row) => Number(row.id) === doomed.id);
				if (index >= 0) events.splice(index, 1);
			}
			return route.fulfill({ headers: cors, json: {} });
		}
		if (url.pathname === '/api/v1/athlete/i77/sport-settings')
			return route.fulfill({ headers: cors, json: [{ types: ['Ride', 'VirtualRide'], ftp: 265 }] });
		if (url.pathname === '/api/v1/athlete/i77/wellness') {
			if (url.searchParams.get('fields')?.includes('hrv'))
				return route.fulfill({
					headers: cors,
					json: [{ id: url.searchParams.get('newest'), restingHR: 47, hrv: 64, sleepSecs: 26_100 }]
				});
			// Like the real API, the reply holds every weighing inside the asked range: two
			// past years at 74 kg and the newest day, which is 70.4 kg when it is today.
			const oldest = url.searchParams.get('oldest')!;
			const newest = url.searchParams.get('newest')!;
			const rows = [
				{ id: daysAgo(400), weight: 74 },
				{ id: daysAgo(200), weight: 74 },
				{ id: newest, weight: newest === localToday() ? 70.4 : 74 }
			].filter((row) => row.id >= oldest && row.id <= newest);
			return route.fulfill({ headers: cors, json: rows });
		}
		const wanted = /^\/api\/v1\/activity\/(\w+)\/fit-file$/.exec(url.pathname)?.[1];
		if (wanted && files[wanted])
			return route.fulfill({
				headers: cors,
				body: files[wanted],
				contentType: 'application/octet-stream'
			});
		if (url.pathname === '/api/v1/athlete/i77/activities' && request.method() === 'POST')
			return route.fulfill({ status: 201, headers: cors, json: { activities: [{ id: 'a1' }] } });
		return route.fulfill({ status: 404, headers: cors, json: {} });
	});
	return sent;
}

/** The sync that connecting starts has fetched thresholds, wellness and the past weights. */
async function synced(sent: Request[]) {
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/wellness')).length
		)
		.toBe(3);
}

/** The bulk-delete requests sent so far, as their parsed bodies. */
function bulkDeletes(sent: Request[]) {
	return sent
		.filter((request) => new URL(request.url()).pathname.endsWith('/events/bulk-delete'))
		.map((request) => request.postDataJSON());
}

/** A background sync finished without a failure at or after this moment. */
async function syncFinished(page: Page, since: number) {
	await expect
		.poll(() =>
			page.evaluate(
				() => JSON.parse(localStorage.getItem('tmw.intervals.sync') ?? '{}').lastOkAt ?? 0
			)
		)
		.toBeGreaterThanOrEqual(since);
}

test('connect with a key, upload one chosen ride, then disconnect', async ({ page }) => {
	const sent = await fakeIntervals(page);
	const card = await openSettings(page, 'intervals');
	await expect(card).toContainText('sent only to intervals.icu');
	const key = card.getByLabel('API key');
	await key.fill('test-key-9876');
	expect(sent).toHaveLength(0);
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	await expect(card).toContainText('…9876');
	await expect(card).not.toContainText('test-key-9876');

	const start = Date.parse('2026-12-10T17:00:00Z');
	await seed(page, {
		'analysis.recordings': [
			{ id: 'ride-up', sport: 'ride', recordedAt: start, durationMinutes: 1 }
		],
		'analysis.samples': [
			{
				id: 'ride-up',
				samples: Array.from({ length: 60 }, (_, i) => ({
					at: start + i * 1000,
					power: 200,
					speedMps: null,
					grade: null,
					hr: null,
					cadence: 90
				}))
			}
		]
	});
	await page.goto('/activity/ride-up');
	await page.getByRole('button', { name: 'Send to Intervals.icu' }).click();
	const upload = page.getByRole('region', { name: 'Intervals.icu' });
	await expect(upload).toContainText('Sends samples and GPS track');
	await upload.getByRole('button', { name: 'Upload', exact: true }).click();
	await expect(upload.getByRole('status')).toHaveText('Uploaded to Intervals.icu.');
	await expect(upload.getByRole('button', { name: 'Upload again' })).toBeVisible();
	const post = sent.find((request) => request.method() === 'POST')!;
	expect(new URL(post.url()).searchParams.get('external_id')).toBe('toomanywatts:ride-up');
	expect(post.url()).not.toContain('test-key');

	await openSettings(page, 'intervals');
	await card.getByRole('button', { name: 'Disconnect' }).click();
	await expect(card.getByText(/^Disconnected\./)).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('tmw.intervals.connection'))).toBeNull();
});

test('a saved key syncs in the background and uploads only rides recorded here', async ({
	page
}) => {
	const connectAt = new Date('2026-12-19T08:00:00');
	await page.clock.install({ time: connectAt });
	const sent = await fakeIntervals(page);
	const card = await openSettings(page, 'intervals');
	await expect(card).toContainText("syncs activities, the coach's plan");
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	// Connecting syncs at once: activities, planned workouts, thresholds and weight come in.
	await expect
		.poll(() => sent.map((request) => new URL(request.url()).pathname))
		.toEqual(
			expect.arrayContaining([
				'/api/v1/athlete/i77/activities',
				'/api/v1/athlete/i77/events',
				'/api/v1/athlete/i77/sport-settings'
			])
		);

	const start = connectAt.getTime() + 10 * 60_000;
	const samples = Array.from({ length: 60 }, (_, i) => ({
		at: start + i * 1000,
		power: 200,
		speedMps: null,
		grade: null,
		hr: null,
		cadence: 90
	}));
	await seed(page, {
		'analysis.recordings': [
			{ id: 'cockpit-ride', sport: 'ride', recordedAt: start, durationMinutes: 1 },
			{ id: 'imported-ride', sport: 'ride', recordedAt: start + 3_600_000, durationMinutes: 1 }
		],
		'analysis.samples': [
			{ id: 'cockpit-ride', samples },
			{ id: 'imported-ride', samples }
		],
		'riding.sessions': [{ id: 'session-1', recordingId: 'cockpit-ride', mode: 'indoor' }]
	});
	// The overnight values of the day came in with that sync: resting HR, HRV and sleep.
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const db = await new Promise<IDBDatabase>((resolve, reject) => {
					const open = indexedDB.open('tmw');
					open.onsuccess = () => resolve(open.result);
					open.onerror = () => reject(open.error);
				});
				const rows = await new Promise<unknown[]>((resolve, reject) => {
					const read = db.transaction('analysis.morning').objectStore('analysis.morning').getAll();
					read.onsuccess = () => resolve(read.result);
					read.onerror = () => reject(read.error);
				});
				db.close();
				return rows;
			})
		)
		.toEqual([
			expect.objectContaining({
				id: '2026-12-19',
				source: 'intervals.icu',
				restingHr: 47,
				hrv: 64,
				sleepSeconds: 26_100,
				sleepScore: null
			})
		]);
	// Let that sync finish first: an hour passing mid-request would time it out.
	await syncFinished(page, connectAt.getTime());
	await page.clock.fastForward('01:01:00');
	await expect
		.poll(() =>
			sent
				.filter((request) => request.method() === 'POST')
				.map((request) => new URL(request.url()).searchParams.get('external_id'))
		)
		.toEqual(['toomanywatts:cockpit-ride']);
	expect(sent.every((request) => !request.url().includes('test-key'))).toBe(true);
	// Leaving the page before the upload is answered would count as a failed sync.
	await syncFinished(page, connectAt.getTime() + 3_600_000);
	await page.reload();
	await expect(card.getByRole('definition').filter({ hasText: /Dec/ }).last()).toBeVisible();
	await expect(card.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
});

test('a refused key stores nothing and says why', async ({ page }) => {
	await fakeIntervals(page);
	const card = await openSettings(page, 'intervals');
	await card.getByLabel('API key').fill('wrong-key');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByRole('alert')).toContainText('refused the API key');
	expect(await page.evaluate(() => localStorage.getItem('tmw.intervals.connection'))).toBeNull();
});

test('imports history in windows, lists skips and continues without refetching', async ({
	page
}) => {
	const today = new Date();
	const day = (back: number) => {
		const date = new Date(today);
		date.setDate(date.getDate() - back);
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	};
	const sent = await fakeIntervals(page, [
		{
			id: 'r1',
			start_date_local: `${day(40)}T08:00:00`,
			type: 'Ride',
			name: 'Long ride',
			source: 'UPLOAD',
			file_type: 'fit'
		},
		{
			id: 's1',
			start_date_local: `${day(10)}T08:00:00`,
			type: 'Swim',
			name: 'Pool',
			source: 'UPLOAD',
			file_type: 'fit'
		},
		{
			id: 'h1',
			start_date_local: `${day(9)}T08:00:00`,
			type: 'Hike',
			name: 'Forest walk',
			source: 'UPLOAD',
			file_type: 'fit'
		}
	]);
	const card = await openSettings(page, 'intervals');
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	// Connecting syncs the last week first; the swim and the walk are older than that.
	await synced(sent);
	const before = sent.length;
	const history = card.getByRole('region', { name: 'Import history' });
	await history.getByLabel('From').fill(day(45));
	await history.getByRole('button', { name: 'Import', exact: true }).click();
	await expect(history.getByRole('status')).toContainText(
		'2 imported, 0 already here, 1 skipped, 0 failed · Up to date'
	);
	await history.locator('summary', { hasText: '1 skipped' }).click();
	await expect(history).toContainText('Forest walk');
	await expect(history).toContainText('Only rides, runs, swims and rows are imported (this is Hike).');
	const lists = sent
		.slice(before)
		.filter((request) => request.method() === 'GET' && request.url().includes('/activities?'));
	// 45 days back fits in one 90-day window, so one list request.
	expect(lists).toHaveLength(1);

	// A second run looks back a week only and fetches no file it has seen.
	await history.getByRole('button', { name: 'Continue', exact: true }).click();
	await expect(history.getByRole('status')).toContainText('0 imported');
	expect(sent.filter((request) => request.url().endsWith('/fit-file'))).toHaveLength(2);
	await page.goto('/activities');
	// The Intervals.icu activity name becomes the stored activity's title.
	await expect(page.getByRole('link', { name: 'Long ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Pool' }).first()).toBeVisible();
});

async function connect(page: Page) {
	const card = await openSettings(page, 'intervals');
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	return card;
}

test('nothing is asked of Intervals.icu while a ride runs in another tab', async ({
	page,
	context
}) => {
	// Whatever a tab without the stand-in would ask must never reach the real service.
	await context.route('https://intervals.icu/**', (route) => route.abort());
	const connectAt = new Date('2026-12-19T08:00:00');
	await page.clock.install({ time: connectAt });
	const sent = await fakeIntervals(page);
	await connect(page);
	await synced(sent);
	await syncFinished(page, connectAt.getTime());

	const cockpit = await context.newPage();
	await cockpit.goto('/player');
	await useSimulator(cockpit);
	await startRide(cockpit, 'free ride');
	await expect(cockpit.getByRole('region', { name: 'Live ride' })).toBeVisible();

	// An hour later a sync is due, but it waits for the ride.
	const before = sent.length;
	await page.clock.fastForward('01:01:00');
	await page.waitForTimeout(1500);
	expect(sent.length).toBe(before);

	// The browser frees the ride when its tab closes; the next check syncs again.
	await cockpit.close({ runBeforeUnload: false });
	await expect
		.poll(async () => {
			await page.clock.fastForward('00:16:00');
			return sent.length;
		})
		.toBeGreaterThan(before);
});

test('the calendar shows Intervals.icu workouts read-only, synced after connecting', async ({
	page
}) => {
	test.setTimeout(120000);
	const sent = await fakeIntervals(page);
	await connect(page);
	await synced(sent);
	const before = sent.length;
	await page.goto('/calendar');
	// No Week button and no separate region: the workout is a bar on its day.
	await expect(page.getByRole('button', { name: 'Week', exact: true })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Planned in Intervals.icu' })).toHaveCount(0);
	// Choose the day and read the card.
	await page.getByRole('button', { name: /Sweet spot 3x12/ }).click();
	const card = page.locator('main section[aria-label]');
	await expect(card).toContainText('Sweet spot 3x12');
	await expect(card).toContainText('1 h 15');
	await expect(card).toContainText('Planned in Intervals.icu');
	await expect(card).toContainText('load 85');
	// Opening the calendar asks Intervals.icu nothing: the copy on this device answers.
	expect(sent).toHaveLength(before);

	// The line with the copy's fetch time and its round Refresh button: on a phone at
	// the bottom of the card of a day that has such a workout, on desktop under the grid.
	const line = page.getByText(/Intervals\.icu, /);
	const refresh = page.getByRole('button', { name: 'Refresh' });
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(card.getByText(/Intervals\.icu, /)).toBeVisible();
	await expect(line.filter({ visible: true })).toHaveCount(1);
	await page.setViewportSize({ width: 1400, height: 900 });
	await expect(card.getByText(/Intervals\.icu, /)).not.toBeVisible();
	await expect(line.filter({ visible: true })).toHaveCount(1);

	// Refresh fetches the copy again, only because the athlete asked.
	const events = () =>
		sent.filter((request) => new URL(request.url()).pathname.endsWith('/events')).length;
	const asked = events();
	await refresh.click();
	await expect.poll(events).toBe(asked + 1);
	const bar = refresh.locator('xpath=..');
	await expect(bar.locator('p[role="alert"]')).toHaveCount(0);

	// Offline the button is off.
	await page.context().setOffline(true);
	await expect(refresh).toBeDisabled();
	await page.context().setOffline(false);
	await expect(refresh).toBeEnabled();

	// The copy stays on this device: reopening the calendar sends nothing.
	const fetched = sent.length;
	await page.reload();
	await expect(page.locator('main section[aria-label]')).toContainText('Sweet spot 3x12');
	expect(sent).toHaveLength(fetched);

	// A failed refresh shows its error, never a silent success. The gateway first retries the
	// drop through its backoff (owner decision D8), so the error takes ~43 s to appear.
	await page.route('https://intervals.icu/**', (route) => route.abort());
	await refresh.click();
	await expect(bar.locator('p[role="alert"]')).not.toHaveCount(0, { timeout: 60000 });
});

test('FTP and weight arrive as dated thresholds with the first sync, then read as unchanged', async ({
	page
}) => {
	const sent = await fakeIntervals(page);
	const card = await connect(page);
	await synced(sent);
	const thresholds = card.getByRole('region', { name: 'FTP and weight' });
	await thresholds.getByRole('button', { name: 'Update', exact: true }).click();
	await expect(thresholds.getByRole('status')).toContainText(
		'FTP 265 W is already in your thresholds. Weight 70.4 kg is already in your thresholds.'
	);
	// The older weights came along on their own days, and today's stays the current one.
	await page.goto('/athlete');
	await page
		.getByRole('button', { name: /^Weight/ })
		.first()
		.click();
	const sheet = page.getByRole('dialog', { name: 'Body weight' });
	await expect(sheet.getByRole('textbox', { name: 'Body weight' })).toHaveValue('70.4');
	await expect(sheet.getByRole('listitem').filter({ hasText: '74.0 kg' })).not.toHaveCount(0);
});

/** A coach plan with one future session on a percent-based library workout. */
async function seedPlan(page: Page) {
	await seed(page, {
		'coaching.plan': [
			{
				id: 'plan-e2e',
				goal: { id: 'goal-e2e', name: 'E2E fondo', date: '2027-06-01', priority: 'B' },
				startDate: '2026-12-01',
				generatedAt: Date.now(),
				revision: 1,
				phase: 'base',
				periodization: 'linear',
				availability: [],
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
						id: 'week-e2e',
						startDate: '2026-12-17',
						endDate: '2026-12-23',
						phase: 'base',
						targetMinutes: 45,
						scheduledMinutes: 45,
						targetTss: null,
						scheduledTss: null,
						rampRate: 0,
						appliedRules: [],
						sessions: [
							{
								id: 'session-e2e',
								date: '2026-12-20',
								status: 'planned',
								phase: 'base',
								workoutId: 'library:z2_steady_68pct_45min',
								minutes: 45,
								intensity: 'easy',
								estimatedTss: null,
								sport: 'ride',
								appliedRules: []
							}
						]
					}
				],
				workoutIds: ['library:z2_steady_68pct_45min'],
				appliedRules: []
			}
		]
	});
}

/** The manifest payload a pushed plan carries, rebuilt here for the import flow. */
function manifestDescription(revision: number): string {
	const session = (id: string, date: string) => ({
		id,
		date,
		workoutId: 'library:z2_steady_68pct_45min',
		workoutName: 'Z2 steady',
		sport: 'ride',
		minutes: 45,
		intensity: 'easy',
		phase: 'base',
		estimatedTss: null
	});
	return JSON.stringify({
		v: 1,
		plan: {
			id: 'plan-remote',
			revision,
			goal: { id: 'goal-remote', name: 'Remote fondo', date: '2027-06-01', priority: 'A' },
			startDate: '2026-12-01',
			phase: 'base',
			periodization: 'linear',
			generatedAt: 1
		},
		sessions: [session('s1', '2026-12-20'), session('s2', '2026-12-21')]
	});
}

test('pushes the coach plan with its workout file and manifest, and deletes only stale plan events', async ({
	page
}) => {
	await page.clock.install({ time: new Date('2026-12-19T08:00:00') });
	const sent = await fakeIntervals(
		page,
		[],
		[
			{
				id: 599,
				start_date_local: '2026-12-20T00:00:00',
				name: 'Old session',
				external_id: 'toomanywatts:plan:plan-e2e:session:old',
				description: null
			},
			{
				id: 598,
				start_date_local: '2026-12-20T00:00:00',
				name: 'Someone else',
				external_id: null,
				description: null
			}
		]
	);
	const card = await openSettings(page, 'intervals');
	await seedPlan(page);
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText(/Connected to Intervals.icu/)).toBeVisible();
	await card.getByRole('button', { name: 'Sync plan now' }).click();
	await expect(card.getByText(/Plan synced: 2 event\(s\)/)).toBeVisible();

	const bulk = sent.find((request) => new URL(request.url()).pathname.endsWith('/events/bulk'));
	expect(bulk).toBeDefined();
	const body = bulk!.postDataJSON() as Record<string, unknown>[];
	expect(body).toHaveLength(2);
	expect(body[0]).toMatchObject({
		category: 'WORKOUT',
		external_id: 'toomanywatts:plan:plan-e2e:session:session-e2e',
		start_date_local: '2026-12-20T00:00:00',
		type: 'Ride',
		moving_time: 2700
	});
	// A null load is omitted, never zero-filled; the human line and the ZWO file ride along.
	expect(body[0]).not.toHaveProperty('icu_training_load');
	expect(body[0].description).toContain('Too Many Watts coach plan');
	expect(body[0].description).not.toContain('---tmw-plan---');
	expect(body[0].filename).toMatch(/\.zwo$/);
	expect(body[0].file_contents).toContain('<workout_file>');
	// The full plan JSON rides in one NOTE-category manifest event, without a workout file.
	expect(body[1]).toMatchObject({
		category: 'NOTE',
		external_id: 'toomanywatts:plan:plan-e2e:manifest',
		name: 'TMW plan data'
	});
	expect(body[1]).not.toHaveProperty('filename');
	expect(body[1].description).toContain('"id":"plan-e2e"');
	expect(body[1].description).toContain('"id":"session-e2e"');

	// Only the stale marked event is deleted; the foreign event is never touched.
	await expect.poll(() => bulkDeletes(sent)).toEqual([[{ id: 599 }]]);
});

test('asks before a plan from another device makes way for this one', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-12-19T08:00:00') });
	const sent = await fakeIntervals(
		page,
		[],
		[
			{
				id: 597,
				start_date_local: '2026-12-22T00:00:00',
				name: 'From the phone',
				external_id: 'toomanywatts:plan:plan-phone:session:a',
				description: null
			}
		]
	);
	const card = await openSettings(page, 'intervals');
	await seedPlan(page);
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText(/Connected to Intervals.icu/)).toBeVisible();
	await card.getByRole('button', { name: 'Sync plan now' }).click();
	await expect(card.getByText(/holds another plan/).first()).toBeVisible();
	const pushes = () =>
		sent.filter((request) => new URL(request.url()).pathname.endsWith('/events/bulk'));
	expect(pushes()).toHaveLength(0);
	await card.getByRole('button', { name: 'Replace it with this plan' }).click();
	await expect(card.getByText(/Plan synced: 2 event\(s\), 1 removed/)).toBeVisible();
	expect(pushes()).toHaveLength(1);
	await expect.poll(() => bulkDeletes(sent)).toEqual([[{ id: 597 }]]);
	await expect(card.getByText(/holds another plan/)).toHaveCount(0);
});

test('resetting the coach deletes the plan events on Intervals.icu right away', async ({
	page
}) => {
	await page.clock.install({ time: new Date('2026-12-19T08:00:00') });
	// A marker from an old push, so connecting does not push or delete anything by itself.
	await page.addInitScript(() => {
		localStorage.setItem(
			'tmw.intervals.planSync',
			JSON.stringify({
				athleteId: 'i77',
				planId: 'plan-e2e',
				revision: 1,
				syncedAt: Date.UTC(2026, 9, 20, 12),
				oldestDay: '2026-10-20',
				newestDay: '2026-12-23'
			})
		);
	});
	const sent = await fakeIntervals(
		page,
		[],
		[
			{
				id: 601,
				start_date_local: '2026-10-20T00:00:00',
				name: 'Old session',
				external_id: 'toomanywatts:plan:plan-e2e:session:session-e2e',
				description: null
			},
			{
				id: 602,
				start_date_local: '2026-10-20T00:00:00',
				name: 'TMW plan data',
				category: 'NOTE',
				external_id: 'toomanywatts:plan:plan-e2e:manifest',
				description: '{}'
			},
			{
				id: 603,
				start_date_local: '2026-10-20T00:00:00',
				name: 'Someone else',
				external_id: null,
				description: null
			}
		]
	);
	const card = await openSettings(page, 'intervals');
	await seedPlan(page);
	const since = await page.evaluate(() => Date.now());
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText(/Connected to Intervals.icu/)).toBeVisible();
	await syncFinished(page, since);
	// The connect sync saw the unchanged revision and deleted nothing.
	expect(bulkDeletes(sent)).toHaveLength(0);

	// Reset the plan on the Coach page; no sync button is pressed anywhere in this flow.
	await page.goto('/coach');
	await expect(page.getByRole('region', { name: 'Today', exact: true })).toBeVisible();
	const sheet = (title: string | RegExp) =>
		page.locator('dialog').filter({ has: page.getByRole('heading', { name: title }) });
	await page.getByRole('button', { name: 'Your plan' }).click();
	await sheet('Your plan').getByRole('button', { name: 'Reset plan' }).click();
	const reset = sheet('Reset plan');
	await expect(reset).toContainText('deleted there right away');
	await reset.getByLabel('Type RESET to confirm').fill('RESET');
	await reset.getByRole('button', { name: 'Reset plan', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	// The reset itself triggered the cleanup: both marked events are deleted, the foreign one stays.
	await expect
		.poll(() => bulkDeletes(sent), { timeout: 30_000 })
		.toEqual([[{ id: 601 }, { id: 602 }]]);
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('tmw.intervals.planSync')))
		.toBeNull();
});

test('imports a plan from the calendar onto a fresh instance, then refuses a second import', async ({
	page
}) => {
	await page.clock.install({ time: new Date('2026-12-19T08:00:00') });
	const sent = await fakeIntervals(
		page,
		[],
		[
			{
				id: 701,
				category: 'NOTE',
				start_date_local: '2026-12-19T00:00:00',
				name: 'TMW plan data',
				external_id: 'toomanywatts:plan:plan-remote:manifest',
				description: manifestDescription(3)
			},
			{
				id: 702,
				start_date_local: '2026-12-20T00:00:00',
				name: 'Z2 steady',
				type: 'Ride',
				moving_time: 2700,
				external_id: 'toomanywatts:plan:plan-remote:session:s1',
				description: 'Synced from TMW; edits here are overwritten on the next sync.'
			}
		]
	);
	const card = await openSettings(page, 'intervals');
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	await expect(card.getByText(/Connected to Intervals.icu/)).toBeVisible();
	await card.getByRole('button', { name: 'Import plan' }).click();
	await expect(card.getByText('Plan imported: 2 session(s).')).toBeVisible();
	// The calendar does not keep the training days, so the athlete is led to them.
	await expect(card.getByRole('link', { name: 'Choose your training days' })).toHaveAttribute(
		'href',
		'/coach'
	);
	// The import marker stops the background sync from re-pushing (and wiping) the imported plan.
	expect(
		sent.filter((request) => new URL(request.url()).pathname.endsWith('/events/bulk'))
	).toHaveLength(0);

	const stored = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const read = (store: string) =>
			new Promise<Record<string, unknown>[]>((resolve, reject) => {
				const request = db.transaction(store).objectStore(store).getAll();
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		const plans = await read('coaching.plan');
		const audits = await read('coaching.audit');
		db.close();
		return { plans, audits };
	});
	expect(stored.plans).toHaveLength(1);
	expect(stored.plans[0]).toMatchObject({ id: 'plan-remote', revision: 1, confidence: 'low' });
	expect(stored.audits.some((entry) => entry.kind === 'plan-imported')).toBe(true);
	// A local plan now exists, so a second import is refused in the UI.
	await expect(card.getByRole('button', { name: 'Import plan' })).toBeDisabled();
	expect(bulkDeletes(sent)).toHaveLength(0);
});

/** Waits until this many activities are stored, so a page opened next cannot race the import. */
async function waitStored(page: Page, count: number) {
	await expect
		.poll(
			() =>
				page.evaluate(async () => {
					// Opening a database that is not there yet would make an empty one.
					if (!(await indexedDB.databases()).some(({ name }) => name === 'tmw')) return 0;
					const db = await new Promise<IDBDatabase>((resolve, reject) => {
						const open = indexedDB.open('tmw');
						open.onsuccess = () => resolve(open.result);
						open.onerror = () => reject(open.error);
					});
					try {
						if (!db.objectStoreNames.contains('analysis.recordings')) return 0;
						return await new Promise<number>((resolve, reject) => {
							const count = db
								.transaction('analysis.recordings')
								.objectStore('analysis.recordings')
								.count();
							count.onsuccess = () => resolve(count.result);
							count.onerror = () => reject(count.error);
						});
					} finally {
						db.close();
					}
				}),
			{ timeout: 15000 }
		)
		.toBe(count);
}

/** A stand-in for the optional same-origin OAuth routes and the intervals.icu side of the flow. */
async function fakeOAuth(
	page: Page,
	config: { clientId: string } | null = { clientId: '42' },
	history: Record<string, unknown>[] = [],
	files: Record<string, Buffer> = {},
	/** A bulk FIT archive to answer download-fit-files with, or 'fail' to refuse it. */
	bulk?: Buffer | 'fail'
) {
	const sent: Request[] = [];
	// The same-origin config route: a 404 means the deployment has no OAuth route.
	await page.route('**/api/intervals-oauth/config', (route) =>
		config ? route.fulfill({ json: config }) : route.fulfill({ status: 404, json: {} })
	);
	await page.route('**/api/intervals-oauth/exchange', async (route) => {
		const request = route.request();
		sent.push(request);
		const body = request.postDataJSON() as { code: string; code_verifier: string };
		if (body.code !== 'fake-code' || body.code_verifier.length < 43)
			return route.fulfill({ status: 400, json: { error: 'invalid_grant' } });
		return route.fulfill({ json: { access_token: 'test-token-never-real' } });
	});
	// The authorize endpoint redirects back to the registered redirect_uri with a code
	// and the same state, exactly like the real provider does.
	await page.route('https://intervals.icu/oauth/authorize**', async (route) => {
		const request = route.request();
		sent.push(request);
		const url = new URL(request.url());
		const state = url.searchParams.get('state') ?? '';
		const redirectUri = url.searchParams.get('redirect_uri') ?? '';
		return route.fulfill({
			status: 302,
			headers: { location: `${redirectUri}?code=fake-code&state=${state}` }
		});
	});
	// The API side accepts the OAuth bearer token and nothing else.
	await page.route('https://intervals.icu/api/v1/**', async (route) => {
		const request = route.request();
		sent.push(request);
		if (request.headers().authorization !== 'Bearer test-token-never-real')
			return route.fulfill({ status: 401, headers: cors, json: {} });
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/athlete/0')
			return route.fulfill({ headers: cors, json: { id: 'i77', name: 'Test Rider' } });
		if (url.pathname === '/api/v1/athlete/i77/activities' && request.method() === 'GET') {
			// The oldest-activity probe omits `newest` (the API defaults it to now).
			const oldest = url.searchParams.get('oldest') ?? '0000-01-01';
			const newest = (url.searchParams.get('newest') ?? '9999-12-31').slice(0, 10);
			const listed = history.filter((row) => {
				const day = String(row.start_date_local).slice(0, 10);
				return day >= oldest && day <= newest;
			});
			return route.fulfill({ headers: cors, json: listed });
		}
		if (/^\/api\/v1\/activity\/[^/]+\/fit-file$/.test(url.pathname)) {
			const id = url.pathname.split('/')[4];
			const bytes = files[id];
			return bytes
				? route.fulfill({ headers: cors, body: bytes, contentType: 'application/octet-stream' })
				: route.fulfill({ status: 404, headers: cors, json: {} });
		}
		if (
			bulk &&
			url.pathname === '/api/v1/athlete/i77/download-fit-files' &&
			request.method() === 'POST'
		) {
			return bulk === 'fail'
				? route.fulfill({ status: 500, headers: cors, json: {} })
				: route.fulfill({ headers: cors, body: bulk, contentType: 'application/zip' });
		}
		// Empty lists keep the rest of the sync (plan, thresholds, wellness) answering cleanly.
		return route.fulfill({
			headers: cors,
			json: request.method() === 'GET' ? [] : {}
		});
	});
	return sent;
}

test('connect with OAuth: no key pasted, the code leaves the URL, the token goes nowhere else', async ({
	page
}) => {
	const sent = await fakeOAuth(page);
	const card = await openSettings(page, 'intervals');
	const button = card.getByRole('button', { name: 'Connect with Intervals.icu' });
	await expect(button).toBeVisible();
	// OAuth is possible here, so the pasted-key option stays hidden (owner decision 2026-12-31).
	await expect(card.getByLabel('API key')).toHaveCount(0);
	await button.click();
	// The flow returns to the callback route and finishes there.
	await expect(page.getByRole('heading', { name: 'Intervals.icu sign-in' })).toBeVisible();
	await expect(page.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	// The single-use code never stays in the address bar.
	expect(page.url()).not.toContain('code=');
	expect(page.url()).not.toContain('state=');
	// The connection is stored as an OAuth credential, never as a pasted key.
	const stored = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('tmw.intervals.connection') ?? '{}')
	);
	expect(stored.credential?.kind).toBe('oauth');
	expect(JSON.stringify(stored)).not.toContain('fake-code');
	// The token appears only in requests to intervals.icu or the app's own origin.
	const appHost = new URL(page.url()).host;
	for (const request of sent) {
		const haystack = JSON.stringify(request.headers()) + (request.postData() ?? '');
		if (!haystack.includes('test-token-never-real')) continue;
		expect(['intervals.icu', appHost]).toContain(new URL(request.url()).host);
	}
	// Settings shows the connected account.
	const again = await openSettings(page, 'intervals');
	await expect(again).toContainText('Test Rider');
});

test('connect with OAuth starts a full history import from the oldest activity', async ({
	page
}) => {
	// Two sports, so the shared fixture dates cannot collide as duplicates.
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	const run = await readFile('src/lib/formats/__fixtures__/run.fit');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'h1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Old ride',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'h2',
				start_date_local: `${daysAgo(30)}T08:00:00`,
				type: 'Run',
				name: 'Old run',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ h1: ride, h2: run }
	);
	const card = await openSettings(page, 'intervals');
	await card.getByRole('button', { name: 'Connect with Intervals.icu' }).click();
	await expect(page.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	// The connect probes the whole history in one wide request…
	const lists = () =>
		sent
			.filter(
				(request) =>
					request.method() === 'GET' &&
					new URL(request.url()).pathname === '/api/v1/athlete/i77/activities'
			)
			.map((request) => new URL(request.url()).searchParams.get('oldest'));
	await expect.poll(lists).toContain('1970-01-01');
	// …and the import the connect starts begins at the oldest activity, not the last week.
	await expect.poll(lists).toContain(daysAgo(60));
	// Both activities were fetched and stored.
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/fit-file')).length
		)
		.toBe(2);
	// Both files are stored before the page reads them, so the list cannot race the import.
	await waitStored(page, 2);
	// The imported activities reach the app under their Intervals.icu names.
	await page.goto('/activities');
	await expect(page.getByRole('link', { name: 'Old ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Old run' }).first()).toBeVisible();
});

test('bulk FIT download imports a window in one request and fetches the rest alone', async ({
	page
}) => {
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	// The archive carries b1 and b2 (plus an entry that matches nothing); b3 is not in it.
	const bulk = await readFile('e2e/fixtures/intervals-bulk-fit.zip');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'b1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Bulk ride',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'b2',
				start_date_local: `${daysAgo(30)}T08:00:00`,
				type: 'Run',
				name: 'Bulk run',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'b3',
				start_date_local: `${daysAgo(10)}T08:00:00`,
				type: 'Ride',
				name: 'Bulk duplicate',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ b3: ride },
		bulk
	);
	const card = await openSettings(page, 'intervals');
	await card.getByRole('button', { name: 'Connect with Intervals.icu' }).click();
	await expect(page.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	// b3 is the same ride as b1, so two of the three are stored.
	await waitStored(page, 2);
	// One bulk request carried the window; only the activity it lacked came one at a time.
	const bulks = sent.filter((request) =>
		new URL(request.url()).pathname.endsWith('/download-fit-files')
	);
	expect(bulks).toHaveLength(1);
	expect(new URL(bulks[0].url()).searchParams.get('ids')).toBe('b1,b2,b3');
	// The two rides of the archive are stored before the third one is asked for.
	await expect
		.poll(() =>
			sent
				.map((request) => new URL(request.url()).pathname)
				.filter((path) => path.endsWith('/fit-file'))
		)
		.toEqual(['/api/v1/activity/b3/fit-file']);
	// b1 and b2 came from the archive; b3 holds the same fixture bytes as b1, so it is
	// already here. The imported activities reach the app under their Intervals.icu names.
	await page.goto('/activities');
	await expect(page.getByRole('link', { name: 'Bulk ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Bulk run' }).first()).toBeVisible();
});

test('a failed bulk download falls back to one file at a time', async ({ page }) => {
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	const run = await readFile('src/lib/formats/__fixtures__/run.fit');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'b1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Bulk ride',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'b2',
				start_date_local: `${daysAgo(30)}T08:00:00`,
				type: 'Run',
				name: 'Bulk run',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ b1: ride, b2: run },
		'fail'
	);
	const card = await openSettings(page, 'intervals');
	await card.getByRole('button', { name: 'Connect with Intervals.icu' }).click();
	await expect(page.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	await waitStored(page, 2);
	// The bulk request failed once; both files then came one at a time and still imported.
	expect(
		sent.filter((request) => new URL(request.url()).pathname.endsWith('/download-fit-files'))
	).toHaveLength(1);
	expect(
		sent.filter((request) => new URL(request.url()).pathname.endsWith('/fit-file'))
	).toHaveLength(2);
	await page.goto('/activities');
	await expect(page.getByRole('link', { name: 'Bulk ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Bulk run' }).first()).toBeVisible();
});

test('the initial import surpasses an exhausted daily OAuth budget (D7)', async ({ page }) => {
	// Two sports, so the shared fixture dates cannot collide as duplicates.
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	const run = await readFile('src/lib/formats/__fixtures__/run.fit');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'h1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Old ride',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'h2',
				start_date_local: `${daysAgo(30)}T08:00:00`,
				type: 'Run',
				name: 'Old run',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ h1: ride, h2: run }
	);
	const card = await openSettings(page, 'intervals');
	// One request of the daily budget is left; the connect's athlete proof spends it.
	await page.evaluate((today) => {
		localStorage.setItem('tmw.intervals.syncBudget', JSON.stringify({ day: today, remaining: 1 }));
	}, localToday());
	await card.getByRole('button', { name: 'Connect with Intervals.icu' }).click();
	await expect(page.getByText('Connected to Intervals.icu as Test Rider.')).toBeVisible();
	// With the budget at zero, the probe and the import still run (D7)…
	const lists = () =>
		sent
			.filter(
				(request) =>
					request.method() === 'GET' &&
					new URL(request.url()).pathname === '/api/v1/athlete/i77/activities'
			)
			.map((request) => new URL(request.url()).searchParams.get('oldest'));
	await expect.poll(lists).toContain('1970-01-01');
	await expect.poll(lists).toContain(daysAgo(60));
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/fit-file')).length
		)
		.toBe(2);
	// …and only the athlete proof spent from the budget.
	const budget = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('tmw.intervals.syncBudget') ?? '{}')
	);
	expect(budget).toEqual({ day: localToday(), remaining: 0 });
	// Both files are stored before the page reads them, so the list cannot race the import.
	await waitStored(page, 2);
	// Both activities were stored.
	await page.goto('/activities');
	await expect(page.getByRole('link', { name: 'Old ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Old run' }).first()).toBeVisible();
});

test('a legacy import state resumes at full speed without reconnecting (D7)', async ({ page }) => {
	test.setTimeout(90000);
	// The athlete connected before D7: the saved import state has no initial field and the
	// daily budget is spent, yet the catch-up must resume at full speed.
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	const run = await readFile('src/lib/formats/__fixtures__/run.fit');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'h1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Old ride',
				source: 'UPLOAD',
				file_type: 'fit'
			},
			{
				id: 'h2',
				start_date_local: `${daysAgo(30)}T08:00:00`,
				type: 'Run',
				name: 'Old run',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ h1: ride, h2: run }
	);
	await page.addInitScript(
		({ today, from }) => {
			try {
				localStorage.setItem(
					'tmw.intervals.connection',
					JSON.stringify({
						athleteId: 'i77',
						athleteName: 'Test Rider',
						connectedAt: Date.now(),
						keyHint: 'oauth',
						credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
					})
				);
				localStorage.setItem(
					'tmw.intervals.import',
					JSON.stringify({ athleteId: 'i77', from, next: from, seen: [] })
				);
				localStorage.setItem(
					'tmw.intervals.syncBudget',
					JSON.stringify({ day: today, remaining: 0 })
				);
			} catch {
				// About:blank has no storage; the app origin does.
			}
		},
		{ today: localToday(), from: daysAgo(60) }
	);
	await page.goto('/activities');
	// The background sync starts on idle and imports despite the spent budget…
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/fit-file')).length,
			{ timeout: 45000 }
		)
		.toBe(2);
	await waitStored(page, 2);
	// …without spending from the budget.
	const budget = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('tmw.intervals.syncBudget') ?? '{}')
	);
	expect(budget).toEqual({ day: localToday(), remaining: 0 });
	// Both activities were stored.
	await page.reload();
	await expect(page.getByRole('link', { name: 'Old ride' }).first()).toBeVisible();
	await expect(page.getByRole('link', { name: 'Old run' }).first()).toBeVisible();
});

test('the import resumes by itself when the app opens during a catch-up (D8)', async ({ page }) => {
	test.setTimeout(90000);
	// A previous session was closed mid-import: the saved state is still catching up and the
	// last run started a minute ago but never finished. Opening any page must resume the
	// import at once, without the athlete pressing anything (owner decision D8).
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	const sent = await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'h1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Old ride',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ h1: ride }
	);
	await page.addInitScript(
		({ from }) => {
			try {
				localStorage.setItem(
					'tmw.intervals.connection',
					JSON.stringify({
						athleteId: 'i77',
						athleteName: 'Test Rider',
						connectedAt: Date.now() - 3_600_000,
						keyHint: 'oauth',
						credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
					})
				);
				localStorage.setItem(
					'tmw.intervals.import',
					JSON.stringify({ athleteId: 'i77', from, next: from, seen: [], initial: true })
				);
				// The interrupted run: started a minute ago, never finished, no error kept.
				localStorage.setItem(
					'tmw.intervals.sync',
					JSON.stringify({
						athleteId: 'i77',
						lastRunAt: Date.now() - 60_000,
						lastOkAt: null,
						lastError: null,
						refused: false
					})
				);
			} catch {
				// About:blank has no storage; the app origin does.
			}
		},
		{ from: daysAgo(60) }
	);
	// The home page, not Settings: the shell starts the sync triggers on every page.
	await page.goto('/');
	// Without D8 the due gate would wait an hour after the interrupted run; with it the
	// catch-up resumes at once and fetches the activity file.
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/fit-file')).length,
			{ timeout: 45000 }
		)
		.toBe(1);
	await waitStored(page, 1);
});

test('a brief connection drop does not stop the import (D8)', async ({ page }) => {
	test.setTimeout(90000);
	// One file request fails as if the connection dropped for a moment; the gateway waits and
	// retries (owner decision D8), so the run continues instead of stopping.
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
	await fakeOAuth(
		page,
		{ clientId: '42' },
		[
			{
				id: 'h1',
				start_date_local: `${daysAgo(60)}T08:00:00`,
				type: 'Ride',
				name: 'Old ride',
				source: 'UPLOAD',
				file_type: 'fit'
			}
		],
		{ h1: ride }
	);
	// The first file request drops; later ones fall through to the fake above.
	let dropped = false;
	await page.route('https://intervals.icu/api/v1/activity/*/fit-file', async (route) => {
		if (!dropped) {
			dropped = true;
			return route.abort();
		}
		return route.fallback();
	});
	await page.addInitScript(
		({ from }) => {
			try {
				localStorage.setItem(
					'tmw.intervals.connection',
					JSON.stringify({
						athleteId: 'i77',
						athleteName: 'Test Rider',
						connectedAt: Date.now() - 3_600_000,
						keyHint: 'oauth',
						credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
					})
				);
				localStorage.setItem(
					'tmw.intervals.import',
					JSON.stringify({ athleteId: 'i77', from, next: from, seen: [], initial: true })
				);
			} catch {
				// About:blank has no storage; the app origin does.
			}
		},
		{ from: daysAgo(60) }
	);
	await page.goto('/');
	// The dropped request is retried after the first backoff wait and the activity lands.
	await waitStored(page, 1);
	expect(dropped).toBe(true);
});

test('the status panel and the intervals panel show the import progress bar and errors', async ({
	page
}) => {
	// A refused key blocks every run, even a forced one, so the seeded mid-import state
	// stays put while both panels are read.
	await fakeOAuth(page, { clientId: '42' });
	await page.addInitScript(
		({ from, next }) => {
			try {
				localStorage.setItem(
					'tmw.intervals.connection',
					JSON.stringify({
						athleteId: 'i77',
						athleteName: 'Test Rider',
						connectedAt: Date.now() - 3_600_000,
						keyHint: 'oauth',
						credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
					})
				);
				localStorage.setItem(
					'tmw.intervals.import',
					JSON.stringify({ athleteId: 'i77', from, next, seen: [], initial: true })
				);
				localStorage.setItem(
					'tmw.intervals.sync',
					JSON.stringify({
						athleteId: 'i77',
						lastRunAt: Date.now() - 60_000,
						lastOkAt: null,
						lastError:
							'Intervals.icu refused the API key. Check it in Settings there, then connect again.',
						refused: true
					})
				);
			} catch {
				// About:blank has no storage; the app origin does.
			}
		},
		{ from: daysAgo(400), next: daysAgo(200) }
	);
	// The status panel mirrors the sync settings: athlete, error, range and the bar.
	const status = await openSettings(page, 'status');
	await expect(status.getByText('Test Rider (i77)')).toBeVisible();
	await expect(status.getByRole('alert').filter({ hasText: 'refused the API key' })).toBeVisible();
	await expect(status.getByRole('progressbar')).toBeVisible();
	// 199 of the 400 days are imported, so the bar reads 50 percent.
	await expect(status.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
	await expect(status.getByText(/\d+ months of \d+ months imported/)).toBeVisible();
	// The intervals panel shows the same bar and the same error.
	const intervals = await openSettings(page, 'intervals');
	await expect(intervals.getByRole('progressbar')).toBeVisible();
	await expect(intervals.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
	await expect(
		intervals.getByRole('alert').filter({ hasText: 'refused the API key' })
	).toBeVisible();
});

test('the status panel says when no Intervals.icu account is connected', async ({ page }) => {
	const panel = await openSettings(page, 'status');
	await expect(panel.getByText('Not connected')).toBeVisible();
});

test('without the OAuth route the button stays hidden and the API key still works', async ({
	page
}) => {
	await fakeOAuth(page, null);
	const card = await openSettings(page, 'intervals');
	await expect(card.getByRole('button', { name: 'Connect with Intervals.icu' })).toBeHidden();
	await expect(card.getByLabel('API key')).toBeVisible();
});
