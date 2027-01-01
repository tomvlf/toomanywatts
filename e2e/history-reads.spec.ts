// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { TODAY, recordings, thresholds } from './fixtures/athlete-year';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import {
	countHistoryReads,
	forgetReads,
	historyReads,
	tracksFor,
	waitForAnalysis,
	type HistoryReads
} from './fixtures/history-reads';

/*
 * Reading the whole history is what makes a page slow on a phone, and it gets slower with every
 * activity. Times differ per machine, but the number of reads does not, so this counts those.
 *
 * A page that fails here now reads more, or less, than the table says. Reading more: use the
 * summaries (`recordings.summaries()`, `climbs.outlines()`), read only the rows the page shows
 * (`many`, `inGroup`, `ofTracks`), or share one read (`sharedRows`). Reading less: lower the
 * number, so that it stays that way.
 */
const once = { summaries: 1 };
const PAGES: readonly (readonly [path: string, reads: HistoryReads])[] = [
	['/', once],
	['/activities', once],
	['/activity/year-10', once],
	['/calendar', once],
	['/coach', once],
	['/athlete', once],
	// The only page that compares every curve of every activity.
	['/time-machine', { summaries: 1, 'activities in full': 1 }],
	['/climbs', { 'climb outlines': 1 }],
	['/climbs/track-year-0:16-73', once],
	['/heatmap', {}],
	// Which sports to offer: a swim or a row shows only for somebody who has one.
	['/library', once],
	['/routes', {}],
	['/player', { summaries: 1, 'climb outlines': 1 }],
	['/settings', once]
];

/** The page's reads once it has loaded and stopped reading. */
async function settledReads(page: Page, expected: HistoryReads) {
	await page.waitForLoadState('networkidle');
	let reads: HistoryReads = {};
	// A slow machine gets time to start reading; a page that reads too much fails after it.
	await expect
		.poll(
			async () => {
				const now = await historyReads(page);
				reads = now.reads;
				return now.quietMs > 1000 && JSON.stringify(reads) === JSON.stringify(expected);
			},
			{ timeout: 15_000 }
		)
		.toBe(true)
		.catch(() => undefined);
	return reads;
}

test.beforeEach(async ({ page }) => {
	test.setTimeout(300_000);
	const activities = recordings(420).map((row) => ({ ...row, trackId: `track-${row.id}` }));
	await installCoachClock(page, TODAY);
	await countHistoryReads(page);
	await seedCoachSeason(page, {
		recordings: activities,
		rows: { 'outdoor.tracks': tracksFor(activities), 'analysis.thresholds': thresholds() }
	});
	await waitForAnalysis(page, activities.length);
});

test('each page reads the history no more than it needs', async ({ page }) => {
	for (const [path, expected] of PAGES) {
		await page.goto(path);
		expect
			.soft(await settledReads(page, expected), `Reads of the whole history by ${path}`)
			.toEqual(expected);
	}
});

test('going from page to page does not read the history again', async ({ page }) => {
	await page.goto('/settings');
	await settledReads(page, once);
	const shared = new Set(Object.keys(once));
	for (const [path, reads] of PAGES) {
		// What an earlier page read is shared; only what no page needed before is read now.
		const expected = Object.fromEntries(
			Object.entries(reads).filter(([name]) => !shared.has(name))
		);
		for (const name of Object.keys(reads)) shared.add(name);
		await forgetReads(page);
		// Follow a link, as the menu does: the app stays loaded.
		await page.evaluate((href) => {
			const link = Object.assign(document.createElement('a'), { href });
			document.body.append(link);
			link.click();
			link.remove();
		}, path);
		await expect(page).toHaveURL((url) => decodeURIComponent(url.pathname) === path);
		expect
			.soft(await settledReads(page, expected), `New reads of the whole history by ${path}`)
			.toEqual(expected);
	}
});

test('a page left open overnight reads again on the new day, and only then', async ({ page }) => {
	// Every look into the database, whatever it reads; from the start, because the app keeps
	// the browser's own functions once it has used them.
	await page.addInitScript(() => {
		const open = IDBDatabase.prototype.transaction;
		const looks = { count: 0 };
		Object.assign(window, { looks });
		IDBDatabase.prototype.transaction = function (...input) {
			looks.count++;
			return open.apply(this, input);
		};
	});
	const looks = () =>
		page.evaluate(() => (window as unknown as { looks: { count: number } }).looks.count);
	const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	for (const path of ['/', '/athlete', '/calendar', '/coach', '/time-machine']) {
		await page.goto(path);
		// The check itself looks into the database once each time, so it is not used here.
		await page.waitForLoadState('networkidle');
		let before = -1;
		await expect
			.poll(
				async () => {
					const last = before;
					before = await looks();
					return before === last;
				},
				{ intervals: [1000], timeout: 20_000 }
			)
			.toBe(true);
		await comeBack();
		await page.waitForTimeout(500);
		expect.soft(await looks(), `${path} on the same day`).toBe(before);
		await page.evaluate(() => {
			const tomorrow = Date.now() + 86_400_000;
			Date.now = () => tomorrow;
		});
		await comeBack();
		await expect.soft.poll(looks, `${path} on the next day`).toBeGreaterThan(before);
	}
});
