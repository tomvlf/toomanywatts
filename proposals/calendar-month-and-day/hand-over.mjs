// SPDX-License-Identifier: Apache-2.0
// Hand-over checks for the calendar page (proposals/calendar-month-and-day/README.md
// section 9): the production build with the CPU slowed down 6x at 390x844 (open the
// page, three months on and back, drag a workout), a keyboard-only walkthrough, and
// the accessibility tree as a screen reader reads it.
//
// Usage: node hand-over.mjs [base]     (default https://localhost:5192, a vite preview
// of a fresh `npm run build`). Writes hand-over-perf.json, hand-over-keyboard.md and
// hand-over-a11y-tree.yml beside this script.
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] ?? 'https://localhost:5192';
const NOW = Date.UTC(2026, 11, 16, 12);
const CPU_RATE = Number(process.env.CPU_RATE ?? 6);
const SUFFIX = process.env.SUFFIX ?? '';

/** The phase-4 seed: a plan with every status, real catalog workout IDs. Call only
 *  once the app has rendered its first read, so its migrations have run; opening the
 *  database earlier would create it empty and break the upgrade. */
async function seed(page) {
	await page.evaluate(async () => {
		const db = await new Promise((res, rej) => {
			const r = indexedDB.open('tmw');
			r.onsuccess = () => res(r.result);
			r.onerror = () => rej(r.error);
		});
		const tx = db.transaction(['coaching.plan', 'coaching.audit', 'analysis.recordings'], 'readwrite');
		const session = (id, date, status, minutes, intens, workoutId, extra = {}) => ({
			id, date, status, phase: 'base', workoutId, minutes, intensity: intens,
			estimatedTss: null, appliedRules: [], ...extra
		});
		const week = (id, startDate, endDate, sessions) => ({
			id, startDate, endDate, phase: 'base', targetMinutes: 240, scheduledMinutes: 240,
			targetTss: null, scheduledTss: null, rampRate: 0, sessions, appliedRules: []
		});
		tx.objectStore('coaching.plan').put({
			id: 'cal-plan', goal: { id: 'cal-goal', name: 'Winter fondo', date: '2026-12-24', priority: 'A' },
			startDate: '2026-12-14', generatedAt: Date.now(), revision: 1, phase: 'base',
			periodization: 'linear', volumeTier: 'low', availability: [], polarizationTargets: null,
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
}

const browser = await chromium.launch();
const report = { base: BASE, cpuSlowdown: CPU_RATE, viewport: '390x844', phases: {} };

/* ---------- A. Performance: production build, CPU 6x, 390x844 ---------- */
{
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		locale: 'en-GB',
		ignoreHTTPSErrors: true
	});
	const page = await context.newPage();
	const cdp = await context.newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
	await page.addInitScript((now) => {
		Date.now = () => now;
		window.__tasks = [];
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries())
				window.__tasks.push({ start: Math.round(entry.startTime), duration: Math.round(entry.duration) });
		}).observe({ entryTypes: ['longtask'] });
	}, NOW);

	const takeTasks = () => page.evaluate(() => window.__tasks.splice(0));
	const longest = (tasks) =>
		tasks.length === 0
			? { longestMs: null, note: 'no task over 50 ms' }
			: {
					longestMs: Math.max(...tasks.map((t) => t.duration)),
					over50ms: tasks.length,
					totalBlockingMs: tasks.reduce((sum, t) => sum + t.duration, 0)
				};

	// Opening (exempt from the 50 ms rule, reported anyway). Seed first: without
	// data the page shows its empty state and no grid. Wait for the app's own first
	// read (grid or empty state) so its migrations have run.
	await page.goto(`${BASE}/calendar`, { timeout: 120_000 });
	await page.waitForFunction(
		() => {
			const main = document.querySelector('main');
			return (
				main != null &&
				(main.querySelector('[data-day]') != null || main.textContent?.includes('Nothing here yet'))
			);
		},
		null,
		{ timeout: 120_000 }
	);
	await seed(page);
	await takeTasks();
	await page.reload({ timeout: 120_000 });
	await page.waitForSelector('.bar[data-drag]', { timeout: 120_000 });
	await page.waitForTimeout(2000);
	report.phases.open = longest(await takeTasks());

	// Three months on and back.
	report.phases.months = [];
	for (const [button, expected] of [
		['Next month', 'January 2027'],
		['Next month', 'February 2027'],
		['Next month', 'March 2027'],
		['Previous month', 'February 2027'],
		['Previous month', 'January 2027'],
		['Previous month', 'December']
	]) {
		await takeTasks();
		await page.getByRole('button', { name: button }).click();
		await page.waitForFunction(
			(want) => document.querySelector('h1')?.textContent?.includes(want),
			expected,
			{ timeout: 60_000 }
		);
		await page.waitForTimeout(1500);
		report.phases.months.push({ button, expected, ...(longest(await takeTasks())) });
	}

	// Drag a workout (Wed 16, the first planned bar) onto Thu 17 (a swap).
	await takeTasks();
	const bar = page.locator('.bar[data-drag]').first();
	const target = page.locator('[data-day="2026-12-17"]');
	const from = await bar.boundingBox();
	const to = await target.boundingBox();
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
	report.phases.dragGesture = longest(await takeTasks());
	await page.mouse.up();
	await page.getByRole('status').filter({ hasText: 'Swapped' }).waitFor({ timeout: 60_000 });
	await page.waitForTimeout(1500);
	report.phases.dragDropAndSave = longest(await takeTasks());

	await context.close();
}

/* ---------- B. Keyboard alone, and the accessibility tree ---------- */
{
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		locale: 'en-GB',
		ignoreHTTPSErrors: true
	});
	const page = await context.newPage();
	await page.addInitScript((now) => {
		Date.now = () => now;
	}, NOW);
	await page.goto(`${BASE}/calendar`, { timeout: 60_000 });
	await page.waitForFunction(
		() => {
			const main = document.querySelector('main');
			return (
				main != null &&
				(main.querySelector('[data-day]') != null || main.textContent?.includes('Nothing here yet'))
			);
		},
		null,
		{ timeout: 60_000 }
	);
	await seed(page);
	await page.reload({ timeout: 60_000 });
	await page.waitForSelector('.bar[data-drag]', { timeout: 60_000 });
	await page.waitForTimeout(1500);

	const active = () =>
		page.evaluate(() => {
			const el = document.activeElement;
			if (!el || el === document.body) return { tag: 'BODY' };
			return {
				tag: el.tagName,
				label: el.getAttribute('aria-label'),
				text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 70),
				day: el.getAttribute?.('data-day') ?? null
			};
		});

	// The tab order, from the top of the page.
	const stops = [];
	for (let i = 0; i < 34; i++) {
		await page.keyboard.press('Tab');
		stops.push(await active());
	}

	// Arrow keys inside the grid: one tab stop, arrows move between days.
	let guard = 0;
	while (guard++ < 40) {
		const now = await active();
		if (now.day) break;
		await page.keyboard.press('Tab');
	}
	const gridStop = await active();
	await page.keyboard.press('ArrowRight');
	const afterRight = await active();
	await page.keyboard.press('ArrowLeft');
	const afterLeft = await active();

	// The Move sheet by keyboard: Enter opens it, Tab stays inside, Escape closes
	// and gives the focus back.
	guard = 0;
	while (guard++ < 60) {
		const now = await active();
		if ((now.label ?? '').startsWith('Move')) break;
		await page.keyboard.press('Tab');
	}
	const moveButton = await active();
	await page.keyboard.press('Enter');
	await page.getByRole('dialog').waitFor({ timeout: 10_000 });
	const inDialog = await page.evaluate(() => !!document.activeElement?.closest('dialog'));
	const tabStopsInDialog = [];
	for (let i = 0; i < 4; i++) {
		await page.keyboard.press('Tab');
		tabStopsInDialog.push(await page.evaluate(() => !!document.activeElement?.closest('dialog')));
	}
	await page.keyboard.press('Escape');
	await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 10_000 });
	const focusReturned = await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? '').startsWith('Move'));

	// The accessibility tree, as a screen reader reads it.
	const tree = await page.locator('main').ariaSnapshot();

	const keyboard = { stops, gridStop, afterRight, afterLeft, moveButton, inDialog, tabStopsInDialog, focusReturned };
	await writeFile(join(HERE, `hand-over-keyboard${SUFFIX}.md`), JSON.stringify(keyboard, null, 2));
	await writeFile(join(HERE, `hand-over-a11y-tree${SUFFIX}.yml`), tree);
	report.keyboard = {
		stops: stops.length,
		gridStop,
		arrowRight: afterRight,
		arrowLeft: afterLeft,
		moveButton,
		sheetFocusInside: inDialog,
		tabStaysInside: tabStopsInDialog,
		focusReturned
	};
	report.a11yTreeLines = tree.split('\n').length;

	await context.close();
}

await browser.close();
await writeFile(join(HERE, `hand-over-perf${SUFFIX}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
