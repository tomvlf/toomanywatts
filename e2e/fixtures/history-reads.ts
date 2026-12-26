// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import type { Recording } from '../../src/lib/contexts/analysis/domain/model';
import type { TrackRow } from '../../src/lib/contexts/outdoor/domain/model';
import { encodeTrack } from '../../src/lib/contexts/outdoor/infrastructure/acl/polyline';

/** What grows with every activity, and how the check names it. */
const STORES = {
	'analysis.recordings': 'activities in full',
	'analysis.samples': 'samples',
	'analysis.climbs': 'climbs in full',
	'analysis.namedAttempts': 'named climb attempts',
	'analysis.jobs': 'analysis jobs',
	'outdoor.tracks': 'tracks'
} as const;
/** How many times each kind of history was read from start to end; what was not is left out. */
export type HistoryReads = Readonly<Record<string, number>>;

type Counter = { rows: Record<string, number>; at: number };
declare global {
	interface Window {
		historyReads: Counter;
	}
}

/** Count every row the page takes out of IndexedDB; call before the first navigation. */
export async function countHistoryReads(page: Page) {
	await page.addInitScript(() => {
		const counter: Counter = (window.historyReads = { rows: {}, at: 0 });
		const add = (name: string, rows: number) => {
			counter.rows[name] = (counter.rows[name] ?? 0) + rows;
			counter.at = performance.now();
		};
		type Digest = { id: string; rows: readonly unknown[] };
		const count = (store: string, rows: readonly unknown[]) => {
			if (store !== 'analysis.digests') return add(store, rows.length);
			// One digest row holds the summaries of a month, or the outlines of every climb.
			for (const digest of rows as readonly Digest[])
				add(digest.id === 'climbs' ? 'climb outlines' : 'summaries', digest.rows.length);
		};
		for (const prototype of [IDBObjectStore.prototype, IDBIndex.prototype])
			for (const method of ['get', 'getAll', 'openCursor'] as const) {
				const read = prototype[method] as (...input: unknown[]) => IDBRequest;
				Object.assign(prototype, {
					[method](this: IDBObjectStore | IDBIndex, ...input: unknown[]) {
						const request = read.apply(this, input);
						const store = 'objectStore' in this ? this.objectStore.name : this.name;
						request.addEventListener('success', () => {
							const { result } = request;
							if (method === 'getAll') count(store, result as unknown[]);
							else if (result) count(store, [method === 'get' ? result : result.value]);
						});
						return request;
					}
				});
			}
	});
}

/** Start counting again without loading the page again. */
export const forgetReads = (page: Page) =>
	page.evaluate(() => {
		window.historyReads.rows = {};
		window.historyReads.at = performance.now();
	});

/** The reads since the page loaded or `forgetReads`, as whole times through the history, and how long ago the last was. */
export async function historyReads(page: Page): Promise<{ reads: HistoryReads; quietMs: number }> {
	const { rows, totals, quietMs } = await page.evaluate(async (stores) => {
		// Taken first: the counts below read no row, but they do take time.
		const rows = { ...window.historyReads.rows };
		const quietMs = performance.now() - window.historyReads.at;
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const tx = db.transaction(stores);
		const totals = Object.fromEntries(
			await Promise.all(
				stores.map(
					(name) =>
						new Promise<[string, number]>((resolve, reject) => {
							const count = tx.objectStore(name).count();
							count.onsuccess = () => resolve([name, count.result]);
							count.onerror = () => reject(count.error);
						})
				)
			)
		);
		db.close();
		return { rows, totals, quietMs };
	}, Object.keys(STORES));
	const total = (name: string) =>
		totals[
			name === 'summaries'
				? 'analysis.recordings'
				: name === 'climb outlines'
					? 'analysis.climbs'
					: name
		];
	const reads: Record<string, number> = {};
	for (const [name, count] of Object.entries(rows)) {
		const all = total(name);
		// Reading one page of a list, or the climbs of one hill, is not reading the history.
		const times = all ? Math.round(count / all) : 0;
		if (times) reads[STORES[name as keyof typeof STORES] ?? name] = times;
	}
	return { reads, quietMs };
}

const METRES_PER_DEGREE = (Math.PI * 6_371_000) / 180;

/**
 * A track for every activity, each with one climb of 1.2 km at 7%, spread over 40 hills. The
 * app itself finds the climbs, so this holds no analysis version that could go out of date.
 */
export function tracksFor(recordings: readonly Recording[]): TrackRow[] {
	return recordings.map((recording, index) => {
		const startedAt = recording.recordedAt!;
		const hill = index % 40;
		return encodeTrack({
			id: `track-${recording.id}`,
			sport: recording.sport!,
			startedAt,
			status: 'saved',
			segments: [
				{
					points: Array.from({ length: 100 }, (_, i) => ({
						lat: 40 + hill * 0.1 + (i * 20) / METRES_PER_DEGREE,
						lng: -30,
						at: startedAt + i * 4000,
						elevation: 50 + Math.min(Math.max(i * 20 - 300, 0), 1200) * 0.07,
						accuracy: 5,
						speedMps: 5,
						paused: false,
						grade: null
					}))
				}
			]
		});
	});
}

/**
 * Wait until the app has analyzed every seeded activity and made its small copies of the
 * history, as it has on a phone in daily use. Before that, pages read more, and rightly so.
 */
export async function waitForAnalysis(page: Page, activities: number) {
	// Opening the climbs makes their outlines when a reload cut that short.
	await page.goto('/climbs');
	const analyzed = () =>
		page.evaluate(async () => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const tx = db.transaction(['analysis.jobs', 'analysis.digests', 'analysis.heatmapMaps']);
			const result = <T>(request: IDBRequest<T>) =>
				new Promise<T>((resolve, reject) => {
					request.onsuccess = () => resolve(request.result);
					request.onerror = () => reject(request.error);
				});
			const [done, outlines, maps] = await Promise.all([
				result(tx.objectStore('analysis.jobs').index('state').count('done')),
				result(tx.objectStore('analysis.digests').count('climbs')),
				result(tx.objectStore('analysis.heatmapMaps').getAllKeys())
			]);
			db.close();
			// The map of all sports together is drawn last.
			const heatmap = maps.some((key) => /^overview:.*:all:/.test(String(key)));
			return { done, outlines: outlines > 0, heatmap };
		});
	// Performance, climbs and named climbs of each activity.
	await expect
		.poll(analyzed, { timeout: 120_000 })
		.toEqual({ done: activities * 3, outlines: true, heatmap: true });
	// The next start finds nothing left to do and remembers that, so later starts skip the check.
	await page.reload();
	// Booting and reconciling after the reload takes longer than the default 5 s on a loaded
	// machine; the same budget as the poll above.
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('tmw:analysis-settled')), {
			timeout: 120_000
		})
		.not.toBeNull();
}
