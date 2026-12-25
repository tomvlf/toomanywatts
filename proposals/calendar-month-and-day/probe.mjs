// SPDX-License-Identifier: Apache-2.0
// Probe: seed the calendar e2e plan, open /calendar, dump what the new page renders.
import { chromium } from '@playwright/test';

const NOW = Date.UTC(2026, 11, 16, 12);
const base = process.env.BASE ?? 'https://localhost:5174';

const browser = await chromium.launch();
const page = await browser.newPage({
	viewport: { width: 390, height: 844 },
	locale: 'en-GB',
	ignoreHTTPSErrors: true
});
page.on('console', (msg) => {
	if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
});
page.on('pageerror', (err) => console.log('PAGE ERROR:', err.message));

await page.addInitScript((now) => {
	Date.now = () => now;
}, NOW);
await page.goto(`${base}/calendar`);
await page.waitForTimeout(1500);

// Seed the same plan as e2e/calendar.spec.ts.
await page.evaluate(async () => {
	const db = await new Promise((resolve, reject) => {
		const request = indexedDB.open('tmw');
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	const tx = db.transaction(['coaching.plan', 'coaching.audit', 'analysis.recordings'], 'readwrite');
	const session = (id, date, status, minutes, estimatedTss, extra = {}) => ({
		id, date, status, phase: 'base', workoutId: 'easy-30', minutes,
		intensity: 'easy', estimatedTss, appliedRules: [], ...extra
	});
	tx.objectStore('coaching.plan').put({
		id: 'cal-plan',
		goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-20', priority: 'A' },
		startDate: '2026-12-14', generatedAt: Date.now(), revision: 1, phase: 'base',
		periodization: 'linear', volumeTier: 'low', availability: [], polarizationTargets: null,
		evidence: { asOf: null, sufficiency: 'missing', ftpWatts: null, recentWeeklyMinutes: null, recentWeeklyTss: null, longestSessionMinutes: null },
		confidence: 'low',
		weeks: [{
			id: 'cal-week', startDate: '2026-12-14', endDate: '2026-12-20', phase: 'base',
			targetMinutes: 240, scheduledMinutes: 240, targetTss: null, scheduledTss: null, rampRate: 0,
			sessions: [
				session('mon', '2026-12-14', 'completed', 60, 50, { completedBy: { recordingId: 'cal-ride', match: 'same-day' } }),
				session('tue', '2026-12-15', 'missed', 45, 35),
				session('wed', '2026-12-16', 'planned', 30, null),
				session('fri', '2026-12-18', 'withheld', 45, 60, { intensity: 'hard' }),
				session('sat', '2026-12-19', 'planned', 60, 45, { sport: 'run' })
			],
			appliedRules: []
		}],
		workoutIds: ['easy-30'], appliedRules: []
	});
	tx.objectStore('coaching.audit').put({
		id: 'cal-generated', planId: 'cal-plan', at: Date.now(), kind: 'plan-generated',
		confidence: 'low', explanation: 'Plan saved for the calendar.', appliedRules: []
	});
	const recordings = tx.objectStore('analysis.recordings');
	recordings.put({ id: 'cal-run', sport: 'run', loadMethod: 'rTSS', recordedAt: Date.UTC(2026, 11, 13, 10), durationMinutes: 30, tss: 35 });
	recordings.put({ id: 'cal-ride', sport: 'ride', loadMethod: 'powerTSS', recordedAt: Date.UTC(2026, 11, 14, 10), durationMinutes: 55, tss: 48, thresholds: { ftp: 250 } });
	recordings.put({ id: 'cal-extra', sport: 'ride', loadMethod: 'powerTSS', recordedAt: Date.UTC(2026, 11, 17, 10), durationMinutes: 40, tss: null, thresholds: { ftp: 250 } });
	await new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error);
	});
	db.close();
});

await page.reload();
await page.waitForTimeout(2500);
console.log('URL:', page.url());
console.log('--- BODY TEXT (390x844) ---');
console.log(await page.locator('body').innerText());
console.log('--- DAY BUTTONS ---');
const buttons = await page.locator('button[aria-pressed]').evaluateAll((els) =>
	els.map((el) => ({
		label: el.getAttribute('aria-label'),
		pressed: el.getAttribute('aria-pressed'),
		tabindex: el.getAttribute('tabindex')
	}))
);
console.log(JSON.stringify(buttons.slice(0, 40), null, 1));
await page.screenshot({ path: '/tmp/probe-phone.png', fullPage: true });

await page.setViewportSize({ width: 1360, height: 850 });
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/probe-desktop.png', fullPage: true });
console.log('--- DESKTOP BODY TEXT ---');
console.log(await page.locator('body').innerText());

await browser.close();
