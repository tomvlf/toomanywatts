// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page, type Request } from '@playwright/test';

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

const cors = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, accept',
	'access-control-allow-methods': 'GET, POST'
};

/** A stand-in for intervals.icu that records every request the app makes. */
async function fakeIntervals(page: Page) {
	const sent: Request[] = [];
	await page.route('https://intervals.icu/**', async (route) => {
		const request = route.request();
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		sent.push(request);
		const url = new URL(request.url());
		if (request.headers().authorization !== `Basic ${btoa('API_KEY:test-key-9876')}`)
			return route.fulfill({ status: 401, headers: cors, json: {} });
		if (url.pathname === '/api/v1/athlete/0')
			return route.fulfill({ headers: cors, json: { id: 'i77', name: 'Test Rider' } });
		if (url.pathname === '/api/v1/athlete/i77/activities' && request.method() === 'POST')
			return route.fulfill({ status: 201, headers: cors, json: { activities: [{ id: 'a1' }] } });
		return route.fulfill({ status: 404, headers: cors, json: {} });
	});
	return sent;
}

test('connect with a key, upload one chosen ride, then disconnect', async ({ page }) => {
	const sent = await fakeIntervals(page);
	await page.goto('/settings');
	const card = page.getByRole('region', { name: 'Intervals.icu', exact: true });
	await expect(card).toContainText('sent only to intervals.icu');
	const key = card.getByLabel('API key');
	await key.fill('test-key-9876');
	expect(sent).toHaveLength(0);
	await card.getByRole('button', { name: 'Test and connect' }).click();
	await expect(card.getByRole('status')).toHaveText('Connected to Intervals.icu as Test Rider.');
	await expect(card).toContainText('ending in 9876');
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
	const upload = page.getByRole('region', { name: 'Intervals.icu' });
	await expect(upload).toContainText("sends this activity's recorded seconds");
	await upload.getByRole('button', { name: 'Upload to Intervals.icu' }).click();
	await expect(upload.getByRole('status')).toHaveText('Uploaded to Intervals.icu.');
	await expect(upload.getByRole('button', { name: 'Upload again' })).toBeVisible();
	const post = sent.find((request) => request.method() === 'POST')!;
	expect(new URL(post.url()).searchParams.get('external_id')).toBe('toomanywatts:ride-up');
	expect(post.url()).not.toContain('test-key');

	await page.goto('/settings');
	await card.getByRole('button', { name: 'Disconnect' }).click();
	await expect(card.getByRole('status')).toContainText('Disconnected');
	expect(await page.evaluate(() => localStorage.getItem('tmw.intervals.connection'))).toBeNull();
});

test('a refused key stores nothing and says why', async ({ page }) => {
	await fakeIntervals(page);
	await page.goto('/settings');
	const card = page.getByRole('region', { name: 'Intervals.icu', exact: true });
	await card.getByLabel('API key').fill('wrong-key');
	await card.getByRole('button', { name: 'Test and connect' }).click();
	await expect(card.getByRole('alert')).toContainText('refused the API key');
	expect(await page.evaluate(() => localStorage.getItem('tmw.intervals.connection'))).toBeNull();
});
