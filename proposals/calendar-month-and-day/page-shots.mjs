// SPDX-License-Identifier: Apache-2.0
// Photographs the built calendar page with the e2e seed on the three screens of shots.mjs,
// light and dark, and checks that today's Start is in view on both phones.
// Usage: node proposals/calendar-month-and-day/page-shots.mjs <out folder>
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] ?? '/tmp/calendar-page-shots';
mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'https://localhost:5174';
const NOW = Date.UTC(2026, 11, 16, 12);

const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1360, 850]
];

const browser = await chromium.launch();
for (const [screen, width, height] of SCREENS) {
	for (const look of ['light', 'dark']) {
		const page = await browser.newPage({
			viewport: { width, height },
			locale: 'en-GB',
			ignoreHTTPSErrors: true,
			colorScheme: look === 'dark' ? 'dark' : 'light'
		});
		await page.addInitScript((now) => {
			Date.now = () => now;
		}, NOW);
		await page.goto(`${base}/calendar`);
		await page.waitForTimeout(1200);
		await page.evaluate(async () => {
			const db = await new Promise((resolve, reject) => {
				const request = indexedDB.open('tmw');
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			const tx = db.transaction(
				['coaching.plan', 'coaching.audit', 'analysis.recordings'],
				'readwrite'
			);
			const session = (id, date, status, minutes, estimatedTss, extra = {}) => ({
				id,
				date,
				status,
				phase: 'base',
				workoutId: 'easy-30',
				minutes,
				intensity: 'easy',
				estimatedTss,
				appliedRules: [],
				...extra
			});
			tx.objectStore('coaching.plan').put({
				id: 'cal-plan',
				goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-20', priority: 'A' },
				startDate: '2026-12-14',
				generatedAt: Date.now(),
				revision: 1,
				phase: 'base',
				periodization: 'linear',
				volumeTier: 'low',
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
						id: 'cal-week',
						startDate: '2026-12-14',
						endDate: '2026-12-20',
						phase: 'base',
						targetMinutes: 240,
						scheduledMinutes: 240,
						targetTss: null,
						scheduledTss: null,
						rampRate: 0,
						sessions: [
							session('mon', '2026-12-14', 'completed', 60, 50, {
								completedBy: { recordingId: 'cal-ride', match: 'same-day' }
							}),
							session('tue', '2026-12-15', 'missed', 45, 35),
							session('wed', '2026-12-16', 'planned', 30, null),
							session('fri', '2026-12-18', 'withheld', 45, 60, { intensity: 'hard' }),
							session('sat', '2026-12-19', 'planned', 60, 45, { sport: 'run' })
						],
						appliedRules: []
					}
				],
				workoutIds: ['easy-30'],
				appliedRules: []
			});
			tx.objectStore('coaching.audit').put({
				id: 'cal-generated',
				planId: 'cal-plan',
				at: Date.now(),
				kind: 'plan-generated',
				confidence: 'low',
				explanation: 'Plan saved for the calendar.',
				appliedRules: []
			});
			const recordings = tx.objectStore('analysis.recordings');
			recordings.put({
				id: 'cal-run',
				sport: 'run',
				loadMethod: 'rTSS',
				recordedAt: Date.UTC(2026, 11, 13, 10),
				durationMinutes: 30,
				tss: 35
			});
			recordings.put({
				id: 'cal-ride',
				sport: 'ride',
				loadMethod: 'powerTSS',
				recordedAt: Date.UTC(2026, 11, 14, 10),
				durationMinutes: 55,
				tss: 48,
				thresholds: { ftp: 250 }
			});
			recordings.put({
				id: 'cal-extra',
				sport: 'ride',
				loadMethod: 'powerTSS',
				recordedAt: Date.UTC(2026, 11, 17, 10),
				durationMinutes: 40,
				tss: null,
				thresholds: { ftp: 250 }
			});
			await new Promise((resolve, reject) => {
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
				tx.onabort = () => reject(tx.error);
			});
			db.close();
		});
		await page.reload();
		await page.waitForTimeout(1500);
		if (look === 'dark') {
			// A dark scheme: the shared dark block carries the calendar's dark set.
			await page.evaluate(() => {
				document.documentElement.setAttribute('data-color-scheme', 'slate');
			});
			await page.waitForTimeout(300);
		}
		await page.screenshot({ path: `${out}/${look}-${screen}.png`, fullPage: false });
		// Today's Start must be in view without scrolling on both phones.
		if (screen !== 'desktop') {
			const start = page.getByRole('button', { name: 'Start' });
			const visible = await start.isVisible().catch(() => false);
			const box = visible ? await start.boundingBox() : null;
			const inView = box != null && box.y + box.height <= height;
			console.log(
				`${look}-${screen}: Start visible=${visible} inView=${inView}${box ? ` y=${Math.round(box.y)} h=${Math.round(box.height)}` : ''}`
			);
		}
		await page.close();
	}
}
await browser.close();
console.log(`shots in ${out}`);
