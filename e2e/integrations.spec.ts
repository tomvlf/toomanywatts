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

const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, accept',
	'access-control-allow-methods': 'GET, POST'
};

/** A stand-in for intervals.icu that records every request the app makes. */
async function fakeIntervals(page: Page, history: Record<string, unknown>[] = []) {
	const sent: Request[] = [];
	const ride = await readFile('src/lib/formats/__fixtures__/ride.fit');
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
		if (url.pathname === '/api/v1/athlete/i77/events')
			return route.fulfill({
				headers: cors,
				json: [
					{
						id: 501,
						start_date_local: `${localToday()}T00:00:00`,
						name: 'Sweet spot 3x12',
						type: 'Ride',
						moving_time: 4500,
						icu_training_load: 85
					}
				]
			});
		if (url.pathname === '/api/v1/athlete/i77/sport-settings')
			return route.fulfill({ headers: cors, json: [{ types: ['Ride', 'VirtualRide'], ftp: 265 }] });
		if (url.pathname === '/api/v1/athlete/i77/wellness')
			return route.fulfill({
				headers: cors,
				json: url.searchParams.get('fields')?.includes('hrv')
					? [{ id: url.searchParams.get('newest'), restingHR: 47, hrv: 64, sleepSecs: 26_100 }]
					: [
							{
								id: url.searchParams.get('newest'),
								weight: url.searchParams.get('newest') === localToday() ? 70.4 : 74
							}
						]
			});
		if (url.pathname === '/api/v1/activity/r1/fit-file')
			return route.fulfill({ headers: cors, body: ride, contentType: 'application/octet-stream' });
		if (url.pathname === '/api/v1/athlete/i77/activities' && request.method() === 'POST')
			return route.fulfill({ status: 201, headers: cors, json: { activities: [{ id: 'a1' }] } });
		return route.fulfill({ status: 404, headers: cors, json: {} });
	});
	return sent;
}

/** The sync that connecting starts has fetched thresholds, wellness and ten years of weights. */
async function synced(sent: Request[]) {
	await expect
		.poll(
			() => sent.filter((request) => new URL(request.url()).pathname.endsWith('/wellness')).length
		)
		.toBe(12);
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
	await expect(card).toContainText('syncs activities, plans, thresholds and wellness');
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
		}
	]);
	const card = await openSettings(page, 'intervals');
	await card.getByLabel('API key').fill('test-key-9876');
	await card.getByRole('button', { name: 'Connect' }).click();
	// Connecting syncs the last week first; the Pool swim is older than that.
	await synced(sent);
	const before = sent.length;
	const history = card.getByRole('region', { name: 'Import history' });
	await history.getByLabel('From').fill(day(45));
	await history.getByRole('button', { name: 'Import', exact: true }).click();
	await expect(history.getByRole('status')).toContainText(
		'1 imported, 0 already here, 1 skipped, 0 failed · Up to date'
	);
	await history.locator('summary', { hasText: '1 skipped' }).click();
	await expect(history).toContainText('Pool');
	await expect(history).toContainText('Only rides and runs are imported (this is Swim).');
	const lists = sent
		.slice(before)
		.filter((request) => request.method() === 'GET' && request.url().includes('/activities?'));
	expect(lists).toHaveLength(2);

	// A second run looks back a week only and fetches no file it has seen.
	await history.getByRole('button', { name: 'Continue', exact: true }).click();
	await expect(history.getByRole('status')).toContainText('0 imported');
	expect(sent.filter((request) => request.url().includes('fit-file'))).toHaveLength(1);
	await page.goto('/activities');
	// The Intervals.icu activity name becomes the stored activity's title.
	await expect(page.getByRole('link', { name: 'Long ride' }).first()).toBeVisible();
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

	// A failed refresh shows its error, never a silent success.
	await page.route('https://intervals.icu/**', (route) => route.abort());
	await refresh.click();
	await expect(bar.locator('p[role="alert"]')).not.toHaveCount(0);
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

/** A stand-in for the optional same-origin OAuth routes and the intervals.icu side of the flow. */
async function fakeOAuth(page: Page, config: { clientId: string } | null = { clientId: '42' }) {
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
		if (new URL(request.url()).pathname === '/api/v1/athlete/0')
			return route.fulfill({ headers: cors, json: { id: 'i77', name: 'Test Rider' } });
		return route.fulfill({ headers: cors, json: {} });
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

test('without the OAuth route the button stays hidden and the API key still works', async ({
	page
}) => {
	await fakeOAuth(page, null);
	const card = await openSettings(page, 'intervals');
	await expect(card.getByRole('button', { name: 'Connect with Intervals.icu' })).toBeHidden();
	await expect(card.getByLabel('API key')).toBeVisible();
});
