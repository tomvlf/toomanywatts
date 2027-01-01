// SPDX-License-Identifier: Apache-2.0
/** Every ride at Intervals.icu arrives on this device, and exactly once. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { encodeFit } from '../src/lib/formats/fit';
import { openSettings } from './settings-panel';

const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, accept, content-type',
	'access-control-allow-methods': 'GET, POST, PUT, DELETE'
};
/** Eight o'clock in the morning, some days ago. */
function morning(daysAgo: number): Date {
	const date = new Date();
	date.setDate(date.getDate() - daysAgo);
	date.setHours(8, 0, 0, 0);
	return date;
}
const pad = (value: number) => String(value).padStart(2, '0');
const dayOf = (date: Date) =>
	`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Ten minutes of riding as a FIT file. */
function fit(start: Date): Buffer {
	const startedAt = start.getTime();
	const encoded = encodeFit({
		sport: 'ride',
		startedAt,
		samples: Array.from({ length: 600 }, (_, second) => ({
			at: startedAt + second * 1000,
			power: 180,
			hr: 140,
			cadence: 90,
			speed: 8,
			lat: null,
			lng: null,
			alt: null
		})),
		laps: []
	} as never);
	if (!encoded.ok) throw new Error(encoded.error);
	return Buffer.from(encoded.value);
}

const RIDES = 6;
/** Six rides at Intervals.icu; every other one was sent by this app from a phone. */
async function intervals(context: BrowserContext) {
	const rides = Array.from({ length: RIDES }, (_, n) => ({ id: `h${n}`, start: morning(40 - n) }));
	const files: string[] = [];
	await context.route('**/api/intervals-oauth/config', (route) =>
		route.fulfill({ status: 404, json: {} })
	);
	await context.route('https://intervals.icu/**', async (route) => {
		const request = route.request();
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		const url = new URL(request.url());
		if (url.pathname === '/api/v1/athlete/i77/activities') {
			const oldest = url.searchParams.get('oldest')!;
			const newest = url.searchParams.get('newest')!.slice(0, 10);
			return route.fulfill({
				headers: cors,
				json: rides
					.filter(({ start }) => dayOf(start) >= oldest && dayOf(start) <= newest)
					.map(({ id, start }, n) => ({
						id,
						start_date_local: `${dayOf(start)}T08:00:00`,
						type: 'Ride',
						name: `Ride ${id}`,
						external_id: n % 2 ? `toomanywatts:on-the-phone-${n}` : null,
						source: 'UPLOAD',
						file_type: 'fit'
					}))
			});
		}
		const file = /\/activity\/(h\d+)\/fit-file$/.exec(url.pathname);
		if (file) {
			files.push(file[1]);
			return route.fulfill({
				headers: cors,
				body: fit(rides.find(({ id }) => id === file[1])!.start),
				contentType: 'application/octet-stream'
			});
		}
		if (url.pathname.endsWith('/download-fit-files'))
			return route.fulfill({ status: 500, headers: cors, json: {} });
		return route.fulfill({ headers: cors, json: request.method() === 'GET' ? [] : {} });
	});
	return files;
}
/** Connects as an earlier visit did; the import starts with the next page. */
const connect = (page: Page) =>
	page.evaluate(
		(from) => {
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
		},
		dayOf(morning(41))
	);
/** The titles of the stored activities, in order. */
const stored = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const rows = await new Promise<{ id: string; name: string }[]>((resolve) => {
			const all = db.transaction('analysis.recordings').objectStore('analysis.recordings').getAll();
			all.onsuccess = () => resolve(all.result);
		});
		db.close();
		return rows.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
	});
const names = async (page: Page) => (await stored(page)).map(({ name }) => name);
const all = Array.from({ length: RIDES }, (_, n) => `Ride h${n}`);
/** The last sync ended well. */
const synced = (page: Page) =>
	expect
		.poll(
			() =>
				page.evaluate(
					() => JSON.parse(localStorage.getItem('tmw.intervals.sync') ?? '{}').lastOkAt ?? null
				),
			{ timeout: 40_000 }
		)
		.not.toBeNull();

test('two open tabs bring every ride in once, also those recorded with this app elsewhere', async ({
	context,
	page
}) => {
	test.setTimeout(120_000);
	const files = await intervals(context);
	await page.goto('/library');
	await expect(page.getByRole('main')).toBeVisible();
	await connect(page);
	const other = await context.newPage();
	await Promise.all([page.goto('/'), other.goto('/')]);
	await synced(page);
	expect(await names(page)).toEqual(all);
	expect([...files].sort()).toEqual(all.map((name) => name.slice(5)));
});

test('a restored backup gets newer rides back, but not the one that was deleted', async ({
	context,
	page
}) => {
	test.setTimeout(150_000);
	await intervals(context);
	await page.addInitScript(() => Reflect.deleteProperty(window, 'showOpenFilePicker'));
	let backups = await openSettings(page, 'backups');
	const downloaded = page.waitForEvent('download');
	await backups.getByRole('button', { name: 'Export backup' }).click();
	const old = await (await downloaded).path();
	await connect(page);
	await page.goto('/');
	await synced(page);
	const gone = (await stored(page))[2]!;
	await page.goto(`/activity/${gone.id}`);
	await page.getByRole('button', { name: 'Delete activity' }).click();
	await page
		.getByRole('dialog', { name: 'Delete activity' })
		.getByRole('button', { name: 'Delete activity', exact: true })
		.click();
	await expect(page).toHaveURL(/\/activities/);

	backups = await openSettings(page, 'backups');
	await backups.getByLabel('Type RESTORE to confirm').fill('RESTORE');
	const chooser = page.waitForEvent('filechooser');
	await backups.getByRole('button', { name: 'Choose file' }).click();
	await (await chooser).setFiles(old);
	await expect(backups.getByRole('status')).toContainText('Backup restored');
	// Rides come in oldest first: with the last one here, the deleted one would be back already.
	await expect
		.poll(() => names(page), { timeout: 40_000 })
		.toEqual(all.filter((name) => name !== gone.name));
});

test('Settings shows a ride that is here twice and removes one after a second tap', async ({
	page
}) => {
	// The value stands there once the activities were read, so the database exists.
	await page.goto('/settings');
	await expect(page.getByRole('link', { name: /^Double activities\s*None/ })).toBeVisible({
		timeout: 20_000
	});
	await page.evaluate(async (startedAt) => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		for (const id of ['first', 'second'])
			tx.objectStore('analysis.recordings').add({
				id,
				name: `The ${id} copy`,
				sport: 'ride',
				recordedAt: startedAt,
				durationMinutes: 60
			});
		await new Promise((resolve) => (tx.oncomplete = resolve));
		db.close();
	}, morning(3).getTime());
	// Written behind the app's back, so only a fresh page reads them.
	await page.reload();
	const panel = await openSettings(page, 'doubles');
	await panel.getByRole('button', { name: /^Delete: The second copy/ }).click();
	await panel.getByRole('button', { name: 'Delete activity' }).click();
	await expect(panel.getByText('No activity is here twice.')).toBeVisible();
	expect(await names(page)).toEqual(['The first copy']);
});
