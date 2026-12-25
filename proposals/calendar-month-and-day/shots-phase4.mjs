import { chromium } from '@playwright/test';
const NOW = Date.UTC(2026, 11, 16, 12);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en-GB', ignoreHTTPSErrors: true });
await page.addInitScript((now) => { Date.now = () => now; }, NOW);
await page.goto('https://localhost:5174/calendar');
await page.waitForTimeout(1000);
// reuse the seed from probe-scroll by importing? inline minimal copy:
await page.evaluate(async () => {
	const db = await new Promise((res, rej) => { const r = indexedDB.open('tmw'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
	const tx = db.transaction(['coaching.plan', 'coaching.audit', 'analysis.recordings'], 'readwrite');
	const session = (id, date, status, minutes, intens, workoutId, extra = {}) => ({ id, date, status, phase: 'base', workoutId, minutes, intensity: intens, estimatedTss: null, appliedRules: [], ...extra });
	const week = (id, startDate, endDate, sessions) => ({ id, startDate, endDate, phase: 'base', targetMinutes: 240, scheduledMinutes: 240, targetTss: null, scheduledTss: null, rampRate: 0, sessions, appliedRules: [] });
	tx.objectStore('coaching.plan').put({
		id: 'cal-plan', goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-24', priority: 'A' },
		startDate: '2026-12-14', generatedAt: Date.now(), revision: 1, phase: 'base', periodization: 'linear', volumeTier: 'low',
		availability: [], polarizationTargets: null,
		evidence: { asOf: null, sufficiency: 'missing', ftpWatts: null, recentWeeklyMinutes: null, recentWeeklyTss: null, longestSessionMinutes: null },
		confidence: 'low',
		weeks: [
			week('cal-week-1', '2026-12-14', '2026-12-20', [
				session('mon', '2026-12-14', 'completed', 60, 'easy', 'library:endurance_steady_57pct_55min', { completedBy: { recordingId: 'cal-ride', match: 'same-day' } }),
				session('wed', '2026-12-16', 'planned', 30, 'easy', 'library:endurance_steady_59pct_28min'),
				session('thu', '2026-12-17', 'planned', 45, 'hard', 'library:ftp_test_2x10min-10min_95pct_43min'),
				session('sat', '2026-12-19', 'planned', 60, 'hard', 'library:anaerobic_2x30s_150pct_58min')
			]),
			week('cal-week-2', '2026-12-21', '2026-12-27', [
				session('tue2', '2026-12-22', 'planned', 40, 'easy', 'library:endurance_steady_59pct_38min'),
				session('fri2a', '2026-12-25', 'planned', 30, 'easy', 'library:endurance_steady_59pct_28min'),
				session('fri2b', '2026-12-25', 'planned', 45, 'hard', 'library:ftp_test_2x10min-10min_95pct_43min'),
				session('fri2c', '2026-12-25', 'planned', 60, 'easy', 'library:endurance_steady_57pct_55min')
			])
		],
		workoutIds: ['library:endurance_steady_57pct_55min'], appliedRules: []
	});
	tx.objectStore('coaching.audit').put({ id: 'cal-generated', planId: 'cal-plan', at: Date.now(), kind: 'plan-generated', confidence: 'low', explanation: 'x', appliedRules: [] });
	tx.objectStore('analysis.recordings').put({ id: 'cal-ride', sport: 'ride', loadMethod: 'powerTSS', recordedAt: Date.UTC(2026, 11, 14, 10), durationMinutes: 55, tss: 48, thresholds: { ftp: 250 } });
	await new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
	db.close();
});
await page.reload();
await page.waitForTimeout(1800);
await page.screenshot({ path: '/tmp/p4-phone-today.png' });
// Add sheet on the free Friday 18.
await page.getByRole('button', { name: 'Friday 18 December: rest', exact: true }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Add', exact: true }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: '/tmp/p4-phone-add.png' });
// Pick the first row, see the toast + added item.
await page.getByRole('dialog').locator('ul.rows li button').first().click();
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/p4-phone-added.png' });
await browser.close();
