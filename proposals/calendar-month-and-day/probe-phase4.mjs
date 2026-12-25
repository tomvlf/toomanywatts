// SPDX-License-Identifier: Apache-2.0
// Probe: seed the calendar e2e plan, then exercise phase 4 — Move sheet, Skip, Add, drag.
import { chromium } from '@playwright/test';

const NOW = Date.UTC(2026, 11, 16, 12);
const base = process.env.BASE ?? 'https://localhost:5174';

const browser = await chromium.launch();
const page = await browser.newPage({
	viewport: { width: 1280, height: 900 },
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
await page.waitForTimeout(1200);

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
await page.waitForTimeout(1500);

const card = () => page.getByRole('region', { name: /Wednesday,? 16 December 2026/ });
console.log('card text:', (await card().innerText()).replace(/\n+/g, ' | '));

// 1. Move sheet on today's planned ride.
await card().getByRole('button', { name: /Move easy ride/i }).click();
await page.waitForTimeout(800);
const sheet = page.getByRole('dialog');
console.log('sheet title:', await sheet.getByRole('heading').innerText());
console.log('sheet rows:', (await sheet.innerText()).replace(/\n+/g, ' | '));
await page.screenshot({ path: '/tmp/cal-p4-move.png' });

// Pick the first offered day.
await sheet.locator('ul.rows li button').first().click();
await page.waitForTimeout(1500);
console.log('after move, url:', page.url());
console.log('toast:', await page.getByRole('status').innerText().catch(() => 'none'));
console.log('card now:', (await page.getByRole('region').innerText()).replace(/\n+/g, ' | ').slice(0, 200));
await page.screenshot({ path: '/tmp/cal-p4-moved.png' });

// 2. Undo.
const undo = page.getByRole('button', { name: 'Undo' });
if (await undo.count()) {
	await undo.click();
	await page.waitForTimeout(1500);
	console.log('after undo, toast:', await page.getByRole('status').innerText().catch(() => 'none'));
	console.log('after undo, url:', page.url());
}

// 3. Skip today's ride, then put it back.
await card().getByRole('button', { name: /Skip easy ride/i }).click();
await page.waitForTimeout(1500);
console.log('after skip, toast:', await page.getByRole('status').innerText().catch(() => 'none'));
console.log('after skip, card:', (await card().innerText()).replace(/\n+/g, ' | '));
await page.screenshot({ path: '/tmp/cal-p4-skipped.png' });
const back = card().getByRole('button', { name: /Put back/i });
if (await back.count()) {
	await back.click();
	await page.waitForTimeout(1500);
	console.log('after put back, toast:', await page.getByRole('status').innerText().catch(() => 'none'));
}

// 4. Add on a free day: choose Thursday 17 (has an activity, not free) — use Monday 21 (free, inside plan? plan ends 20th... use Friday 18? has held session).
// Free day inside the plan: none in this seed except... 17 has activity. Try the 21st (outside plan) to see Add hidden, then check a free in-plan day via next week seed later.
await page.getByRole('button', { name: /Monday 21 December/ }).click();
await page.waitForTimeout(600);
console.log('21st card:', (await page.getByRole('region').innerText()).replace(/\n+/g, ' | '));

// 5. Drag: mouse-drag Saturday's planned run bar onto Thursday 17.
const sat = page.getByRole('button', { name: /Saturday 19 December/ });
const thu = page.getByRole('button', { name: /Thursday 17 December/ });
const bar = sat.locator('.bar.planned');
const from = await bar.boundingBox();
const to = await thu.boundingBox();
if (from && to) {
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 20, { steps: 4 });
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
	await page.screenshot({ path: '/tmp/cal-p4-dragging.png' });
	await page.mouse.up();
	await page.waitForTimeout(1500);
	console.log('after drag, toast:', await page.getByRole('status').innerText().catch(() => 'none'));
	console.log('after drag, url:', page.url());
	await page.screenshot({ path: '/tmp/cal-p4-dropped.png' });
} else console.log('drag: bar or target not found', { from, to });

await browser.close();
