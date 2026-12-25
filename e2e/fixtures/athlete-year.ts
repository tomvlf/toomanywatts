// SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';
import type { Recording } from '../../src/lib/contexts/analysis/domain/model';
import type { ThresholdEntry } from '../../src/lib/contexts/analysis/domain/thresholds';

/** One athlete's 15 months of rides and runs up to 23 December 2026, for the Time machine. */
export const TODAY = '2026-12-23';
const DAY = 86_400_000;
const today = Date.parse(`${TODAY}T00:00:00Z`);

/** From this day on: FTP, threshold pace, weight. The run is first known on 1 March. */
const RIDE = [
	['2025-12-07', 232, 75.4],
	['2026-02-08', 241, 74.8],
	['2026-04-12', 252, 73.2],
	['2026-06-21', 264, 71.8],
	['2026-09-06', 246, 73.4],
	['2026-10-18', 255, 72.6]
] as const;
const RUN = [
	['2026-03-01', 312, 74.2],
	['2026-09-20', 304, 73.2],
	['2026-11-22', 292, 72.6]
] as const;

const entry = (sport: string, date: string, more: Partial<ThresholdEntry>): ThresholdEntry => ({
	id: `${sport}:${date}`,
	sport,
	effectiveFrom: Date.parse(`${date}T00:00:00Z`),
	ftp: null,
	paceSeconds: null,
	hr: null,
	enteredAt: 0,
	...more
});
export const thresholds = (weight = true): ThresholdEntry[] => [
	...RIDE.map(([date, ftp, kg]) => entry('ride', date, { ftp, ...(weight && { weightKg: kg }) })),
	...RUN.map(([date, paceSeconds]) => entry('run', date, { paceSeconds }))
];

/** How hard the training is, `back` days ago: builds to summer, rests in August, builds again. */
const season = (back: number) =>
	back < 120 ? 1.15 - back / 300 : back < 150 ? 0.15 : Math.max(0.45, 1.3 - (back - 150) / 260);

export function recordings(count = 460): Recording[] {
	const rows: Recording[] = [];
	for (let back = 0; back < count; back++) {
		if (back % 7 === 2 || back % 7 === 5) continue;
		const recordedAt = today - back * DAY + 9 * 3_600_000;
		const run = back % 7 === 3 && back < 300;
		const share = season(back);
		const tss = Math.round((run ? 45 : 80) * share * (0.8 + ((back * 37) % 40) / 100));
		const curve = (values: readonly (readonly [number, number])[]) =>
			values.map(([seconds, value]) => ({ seconds, value: Math.round(value) }));
		const form = 0.9 + share * 0.12;
		rows.push({
			id: `year-${back}`,
			sport: run ? 'run' : 'ride',
			recordedAt,
			durationMinutes: Math.round(tss * 1.05),
			tss,
			loadMethod: run ? 'rTSS' : 'powerTSS',
			performance: run
				? {
						tss,
						loadMethod: 'rTSS',
						paceCurve: curve([
							[60, 225 / form],
							[300, 262 / form],
							[1200, 290 / form]
						])
					}
				: {
						tss,
						loadMethod: 'powerTSS',
						powerCurve: curve([
							[5, 810 * form],
							[60, 455 * form],
							[300, 300 * form],
							[1200, 252 * form]
						])
					}
		});
	}
	return rows;
}

/** Put rows in the app's own database; the page must have been open once. */
export async function seedAthlete(
	page: Page,
	rows: { recordings?: readonly Recording[]; thresholds?: readonly ThresholdEntry[] }
) {
	await page.evaluate(async ({ recordings = [], thresholds = [] }) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
			for (const row of recordings) tx.objectStore('analysis.recordings').put(row);
			for (const row of thresholds) tx.objectStore('analysis.thresholds').put(row);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rows);
}
