// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';
import { closeOptions, finishRide, openOptions, saveRide } from './ride';

/**
 * Coach page: "Pull the road". Once a plan exists the page is the road scene with the
 * Today card; everything the old details/summary sections held moved into sheets:
 *
 * - region "Today" heading "Ride · easy"      -> region "Today" heading "Easy ride"
 * - heading "Rest" + rule ids in the region   -> heading "Rest day"; rule ids live in
 *   "Your plan" › "All N weeks" › region "History" (the audit explanations)
 * - region "How do you feel today?"           -> the "How do you feel?" row of the current
 *   week's details (wide: the panel aside; narrow: the popup opened from a road stop)
 * - region "Guardrail warnings"               -> "Your plan" › "Checks"
 * - summaries "Full plan" / "Missed sessions" / "Change goal or days" / "Reset coaching
 *   plan"                                        -> the row of the same meaning in "Your plan"
 * - "Where you stand" (FormTiles)             -> the Fitness/Fatigue/Form facts of "Your plan"
 *   and the "Heart rate" row for heart rate, decoupling and threshold estimates
 *
 * Sheets are real <dialog>s that stack (ui/Sheet.svelte); a sheet is located by its heading.
 */

/** Seed one past planned session plus today's session to exercise explicit confirmation. */
async function seedPlans(
	page: Page,
	highZone = false,
	hardToday = highZone,
	todayWorkout = 'easy-30'
) {
	await page.evaluate(
		async ([highZone, hardToday, todayWorkout]) => {
			const openRequest = indexedDB.open('tmw');
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				openRequest.onsuccess = () => resolve(openRequest.result);
				openRequest.onerror = () => reject(openRequest.error);
			});
			const tx = db.transaction(
				['coaching.plan', 'coaching.audit', 'analysis.recordings'],
				'readwrite'
			);
			const plans = tx.objectStore('coaching.plan');
			const audits = tx.objectStore('coaching.audit');
			const now = Date.now();
			const today = new Date(now).toISOString().slice(0, 10);
			const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
				.toISOString()
				.slice(0, 10);
			// The latest plan has one eligible miss and one current session; the older plan stays empty.
			const makePlan = (id: string, generatedAt: number, withSession: boolean) => ({
				id,
				goal: { id: `${id}-goal`, name: `${id} fondo`, date: '2027-03-01', priority: 'B' },
				startDate: withSession ? yesterday : today,
				generatedAt,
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
				weeks: withSession
					? [
							{
								id: `${id}-week`,
								startDate: withSession ? yesterday : today,
								endDate: today,
								phase: 'base',
								targetMinutes: withSession ? 60 : 30,
								scheduledMinutes: withSession ? 60 : 30,
								targetTss: null,
								scheduledTss: null,
								rampRate: 0,
								sessions: [
									...(withSession
										? [
												{
													id: `${id}-missed`,
													date: yesterday,
													status: 'planned',
													phase: 'base',
													workoutId: 'easy-30',
													minutes: 30,
													intensity: 'easy',
													estimatedTss: null,
													appliedRules: []
												}
											]
										: []),
									{
										id: `${id}-session`,
										date: today,
										status: 'planned',
										phase: 'base',
										workoutId: todayWorkout,
										minutes: 30,
										intensity: hardToday ? 'hard' : 'easy',
										estimatedTss: null,
										appliedRules: []
									}
								],
								appliedRules: []
							}
						]
					: [],
				workoutIds: withSession ? [...new Set(['easy-30', todayWorkout])].sort() : [],
				appliedRules: []
			});
			const older = makePlan('older', now - 1000, false);
			const latest = makePlan('latest', now, true);
			plans.put(older);
			plans.put(latest);
			if (highZone) {
				const firstAt = now - 3_600_000;
				tx.objectStore('analysis.recordings').put({
					id: 'high-zone-ride',
					sport: 'ride',
					recordedAt: firstAt,
					performance: {
						tss: null,
						loadMethod: 'none',
						measuredHighZone: { seconds: 1500, firstAt, lastAt: firstAt + 1_499_000 }
					}
				});
			}
			audits.put({
				id: 'older-generated',
				planId: older.id,
				at: older.generatedAt,
				kind: 'plan-generated',
				confidence: 'low',
				explanation: 'Older plan saved for the earlier event.',
				appliedRules: []
			});
			audits.put({
				id: 'latest-generated',
				planId: latest.id,
				at: latest.generatedAt,
				kind: 'plan-generated',
				confidence: 'low',
				explanation: 'Latest plan saved for the upcoming fondo.',
				appliedRules: []
			});
			await new Promise<void>((resolve, reject) => {
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
				tx.onabort = () => reject(tx.error);
			});
			db.close();
		},
		[highZone, hardToday, todayWorkout] as const
	);
}

/** Open one collapsed plan-setup section by its summary, leaving an open one as it is. */
async function expand(page: Page, summary: string) {
	const toggle = page.locator('summary').filter({ hasText: new RegExp(`^${summary}$`) });
	if (!(await toggle.evaluate((node) => (node.parentElement as HTMLDetailsElement).open)))
		await toggle.click();
}

/** Pick a goal by its poster in the plan setup. */
const pickGoal = (root: Page | Locator, name: string) =>
	root.getByRole('button', { name: new RegExp(`^${name}`) }).click();

/** Set what the options drawer holds; every option has a default until then. */
async function planOptions(
	root: Page | Locator,
	options: Readonly<{ name?: string; start?: string; goal?: string; choose?: readonly RegExp[] }>
) {
	await root.getByRole('button', { name: 'Options' }).click();
	const drawer = root.getByRole('dialog', { name: 'Options' });
	if (options.name !== undefined) await drawer.getByLabel('Goal name').fill(options.name);
	if (options.start) await drawer.getByLabel('Start date').fill(options.start);
	if (options.goal) await drawer.getByLabel('Goal date').fill(options.goal);
	for (const name of options.choose ?? []) await drawer.getByRole('radio', { name }).check();
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(drawer).toBeHidden();
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayButton = (root: Page | Locator, day: string) =>
	root
		.getByRole('group', { name: 'Training days' })
		.getByRole('button', { name: new RegExp(`^${day}`) });
const dayMinutes = (root: Page | Locator, day: string) =>
	root.getByRole('spinbutton', { name: `${day}, most minutes` });

/** Train on exactly these days, at most these minutes, in this sport. */
async function trainingDays(
	root: Page | Locator,
	minutes: Readonly<Record<string, number>>,
	sport?: 'Ride' | 'Run'
) {
	for (const day of DAYS) {
		const button = dayButton(root, day);
		if (((await button.getAttribute('aria-pressed')) === 'true') !== day in minutes)
			await button.click();
	}
	for (const [day, value] of Object.entries(minutes)) {
		await dayMinutes(root, day).fill(String(value));
		if (sport)
			await root
				.getByRole('group', { name: `${day} sport` })
				.getByRole('radio', { name: sport })
				.check();
	}
}

/** A sheet (dialog) located by its own heading text. */
const sheet = (page: Page, title: string | RegExp) =>
	page.locator('dialog').filter({ has: page.getByRole('heading', { name: title }) });

/** Today's card on the road page. */
const todayCard = (page: Page) => page.getByRole('region', { name: 'Today', exact: true });

/** Open the "Your plan" sheet from the round button on the road. No other sheet may be open. */
async function openYourPlan(page: Page) {
	await page.getByRole('button', { name: 'Your plan' }).click();
	const plan = sheet(page, 'Your plan');
	await expect(plan).toBeVisible();
	return plan;
}

/** Open one row of the "Your plan" sheet; the sub-sheet stacks above it.
 *  Opens the "Your plan" sheet first when no sheet is open yet. */
async function openPlanRow(page: Page, row: string | RegExp, title: string | RegExp) {
	if ((await page.locator('dialog[open]').count()) === 0) await openYourPlan(page);
	await sheet(page, 'Your plan').getByRole('button', { name: row }).click();
	const sub = sheet(page, title);
	await expect(sub).toBeVisible();
	return sub;
}

/** Close every open sheet; Escape closes the topmost one and reveals the one below. */
async function closeSheets(page: Page) {
	for (let i = 0; i < 6 && (await page.locator('dialog[open]').count()) > 0; i++) {
		await page.keyboard.press('Escape');
		await page.waitForTimeout(120);
	}
	await expect(page.locator('dialog[open]')).toHaveCount(0);
}

/** The saved plan and its audit history: "Your plan" › "All N weeks" (PlanView).
 *  Returns the weeks sheet; close it again before touching the road or the card. */
async function showPlan(page: Page) {
	await expect(todayCard(page)).toBeVisible();
	await openYourPlan(page);
	return openPlanRow(page, /All \d+ weeks/, /All \d+ weeks/);
}

/** The audit history inside the weeks sheet. */
const historyOf = (weeks: Locator) => weeks.getByRole('region', { name: 'History' });

/** On a phone the week details sit in a popup opened from the stop under the bike. */
async function openCurrentWeekPopup(page: Page) {
	const stop = page.getByRole('button', { name: /^Week \d+, this week/ });
	await expect(stop).toBeVisible();
	await stop.click();
	const popup = page
		.locator('dialog[open]')
		.filter({ has: page.getByRole('button', { name: 'Week before' }) });
	await expect(popup).toBeVisible();
	return popup;
}

/** Open the wellness check-in sheet from the current week's details: the panel row on a
 *  wide page, the week popup on a phone. Returns the "How do you feel?" sheet. */
async function openCheckIn(page: Page) {
	if ((await page.getByRole('button', { name: 'How do you feel?' }).count()) === 0)
		await openCurrentWeekPopup(page);
	await page.getByRole('button', { name: 'How do you feel?' }).click();
	const feel = sheet(page, 'How do you feel?');
	await expect(feel).toBeVisible();
	return feel;
}

/** The planned session's record: the first on the shelf, before the free ride and outside. */
const plannedStart = (page: Page) =>
	page.getByRole('button', { name: /^Start (?!free |outside)/i }).first();

/** Confirm the saved overview and that an explicit miss revises the plan and audit on-device. */
test("shows today's guidance and adapts only an explicitly confirmed missed session", async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});

	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	await seedPlans(page);
	await page.reload();

	const card = todayCard(page);
	await expect(card).toBeVisible();
	await expect(page.getByRole('heading', { name: 'latest fondo', level: 1 })).toBeVisible();
	// The card prescribes the planned easy workout.
	await expect(card.getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	await expect(card).toContainText('30 min');

	const weeks = await showPlan(page);
	const history = historyOf(weeks);
	await expect(history).toContainText(
		"Today's recommendation is the planned easy workout easy-30 (30 minutes)."
	);
	await expect(history).toContainText('missing-or-limited-evidence');
	await expect(weeks.getByText(/TSS --/).first()).toBeVisible();
	await expect(historyOf(weeks).getByRole('heading', { name: 'History' })).toBeVisible();
	await expect(history).toContainText('Latest plan saved for the upcoming fondo.');
	await closeSheets(page);

	const missed = await openPlanRow(page, 'Missed sessions', 'Missed sessions');
	await missed.getByRole('checkbox', { name: 'Confirm missed Ride session on 2026-12-11' }).check();
	await expect(missed.getByRole('button', { name: 'Adapt plan' })).toBeDisabled();
	await missed.getByRole('checkbox', { name: 'I missed these' }).check();
	await expect(missed.getByRole('button', { name: 'Adapt plan' })).toBeEnabled();
	await missed.getByRole('button', { name: 'Adapt plan' }).click();
	await expect(missed.getByRole('status')).toContainText('Plan adapted.');
	await closeSheets(page);

	const adapted = await showPlan(page);
	await expect(adapted.getByText('Ride · easy · missed')).toBeVisible();
	await expect(historyOf(adapted)).toContainText('missed-session-no-make-up');
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('reviews measured training load without confirming a missed session', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, true);
	await page.reload();

	let weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · hard · planned')).toBeVisible();
	await closeSheets(page);

	const missed = await openPlanRow(page, 'Missed sessions', 'Missed sessions');
	const review = missed.getByRole('region', { name: 'Review load' });
	await review.getByRole('button', { name: 'Review', exact: true }).click();
	await expect(review.getByRole('status')).toContainText('Plan updated.');
	await closeSheets(page);

	// The guardrail run fills the road report: one sign per check, unknown never shown as clear.
	const checks = await openPlanRow(page, 'Checks', 'Checks');
	await expect(checks.getByRole('region', { name: /^Road report: \d+ clear/ })).toBeVisible();
	await expect(checks.getByText('cannot be checked', { exact: true }).first()).toBeVisible();
	await closeSheets(page);

	// The season is drawn as a climb with today's week marked in the week strip.
	const popup = await openCurrentWeekPopup(page);
	await expect(popup.getByRole('img', { name: 'Your season as a climb' })).toBeVisible();
	await expect(
		popup.getByRole('group', { name: /^Week \d+$/ }).getByRole('button', { name: /, today:/ })
	).toHaveCount(1);
	await closeSheets(page);

	// A calibrated easy library ride fits the same minutes, so the hard session is replaced.
	weeks = await showPlan(page);
	await expect(todayCard(page).getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	await expect(weeks.getByText('Ride · hard · planned')).toHaveCount(0);
	await expect(historyOf(weeks)).toContainText(
		/guardrail-high-zone-time: At least 25 minutes above 105% of threshold/
	);
	await closeSheets(page);

	await page.clock.setFixedTime(new Date('2026-12-12T12:01:00Z'));
	await page.reload();
	await showPlan(page);
	await expect(todayCard(page).getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	await closeSheets(page);
	const missedAgain = await openPlanRow(page, 'Missed sessions', 'Missed sessions');
	const reviewAgain = missedAgain.getByRole('region', { name: 'Review load' });
	await reviewAgain.getByRole('button', { name: 'Review', exact: true }).click();
	await expect(reviewAgain.getByRole('status')).toContainText('No plan changes.');
	await closeSheets(page);
	weeks = await showPlan(page);
	await expect(historyOf(weeks).getByText('Plan reviewed', { exact: true })).toBeVisible();
});

test('a sore wellness check-in withholds today’s hard session and the history says why', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date('2026-12-12T07:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, false, true);
	await page.reload();

	let weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · hard · planned')).toBeVisible();
	await closeSheets(page);

	const feel = await openCheckIn(page);
	await expect(feel.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	await feel
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await feel.getByRole('button', { name: 'Save', exact: true }).click();
	// A saved check-in closes the sheet; the revised decision shows on the card.
	await expect(feel).toBeHidden();
	await expect(todayCard(page).getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	await closeSheets(page);

	weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · hard · planned')).toHaveCount(0);
	await expect(historyOf(weeks)).toContainText(/automatic-evidence-check/);
	await expect(historyOf(weeks)).toContainText(/guardrail-soreness:/);
	await closeSheets(page);

	const coverage = await openPlanRow(page, 'Recording coverage', 'Recording coverage');
	await expect(coverage.getByText('--', { exact: true })).toBeVisible();
	await coverage.getByLabel('Since', { exact: true }).fill('2026-12-01');
	await coverage
		.getByRole('checkbox', { name: /Every session since then is recorded here/ })
		.check();
	await coverage.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(coverage.getByText('Saved.')).toBeVisible();
	await closeSheets(page);

	await page.reload();
	const feelAgain = await openCheckIn(page);
	await expect(
		feelAgain
			.getByRole('group', { name: 'How sore are your muscles?' })
			.getByRole('radio', { name: '6 of 7' })
	).toBeChecked();
	await closeSheets(page);
	const coverageAgain = await openPlanRow(page, 'Recording coverage', 'Recording coverage');
	await expect(coverageAgain.getByText('1 Dec 2026')).toBeVisible();
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

/** Start from a fresh database, exercise the worker-backed planner, and verify the saved audit after reload. */
test('creates a conservative cycling plan without seeded history', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});

	// Before the calibrated library ever loaded, only built-ins exist and none fits 45 minutes.
	await page.route('**/workouts/index.json.gz', (route) => route.abort());
	await page.goto('/coach');
	await pickGoal(page, 'Get fitter');
	// Waiting for the worker itself ensures the browser cannot silently plan on the UI thread.
	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await planOptions(page, { name: 'Winter fondo', start: '2026-12-14', goal: '2027-02-28' });
	await trainingDays(page, { Monday: 45 });
	await worker;
	await expect(page.getByRole('region', { name: 'New plan' }).getByRole('alert')).toContainText(
		'No complete easy workout fits'
	);

	// Online again: the library supplies a calibrated easy ride that fits the same 45 minutes.
	await page.unroute('**/workouts/index.json.gz');
	await page.getByRole('button', { name: 'Create plan' }).click();
	let weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Winter fondo', level: 1 })).toBeVisible();
	const prescribed = weeks.locator('.sessions a').first();
	// Named as the library names it, never by its ID.
	await expect(prescribed).toHaveText(/^\s*Endurance[^_:]*$/);
	expect(await prescribed.getAttribute('href')).toMatch(/^\/workout\/library(:|%3A)/);
	await expect(historyOf(weeks).getByText('Plan created', { exact: true })).toBeVisible();
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	await page.reload();
	weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Winter fondo', level: 1 })).toBeVisible();
	await expect(historyOf(weeks).getByText('Plan created', { exact: true })).toBeVisible();
});

/** Seed one week of real rides every seven days so history stays fresh and supported. */
async function seedRidingHistory(page: Page) {
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		const ride = (id: string, month: number, day: number) =>
			recordings.put({
				id,
				sport: 'ride',
				loadMethod: 'powerTSS',
				recordedAt: Date.UTC(2026, month, day, 10),
				durationMinutes: 150,
				tss: 100,
				thresholds: { ftp: 250 }
			});
		ride('history-ride-1', 10, 14);
		ride('history-ride-2', 10, 21);
		ride('history-ride-3', 10, 28);
		// The newest ride is exactly seven days old, still within the freshness check.
		ride('history-ride-4', 11, 5);
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	});
}

/**
 * Real saved riding history must reach the generated plan: the setup states the
 * measured weekly average, the plan starts from it instead of the no-history
 * ceiling, projected TSS comes from saved load, and hard work is allowed.
 */
test('generates a plan from saved riding history instead of assuming none', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedRidingHistory(page);
	await page.reload();

	await pickGoal(page, 'Get fitter');
	await planOptions(page, { name: 'History fondo', start: '2026-12-14', goal: '2027-02-28' });
	// Four Saturday rides in the last eight full weeks: the setup starts with Saturday on.
	await expect(dayMinutes(page, 'Saturday')).toHaveValue('150');
	await expect(dayButton(page, 'Monday')).toHaveAttribute('aria-pressed', 'false');
	await trainingDays(page, { Monday: 120, Thursday: 120 });
	await expand(page, 'Season details');
	const summary = page.getByLabel('Season summary');
	await expect(summary).toContainText(/Most per week\s*4 h/);
	// The four weeks up to today hold three of the rides and a week of rest: 450 / 4.
	await expect(summary).toContainText(/Recent rides\s*1 h 53 a week/);

	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	const weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'History fondo', level: 1 })).toBeVisible();
	// The first week starts at the measured weekly volume, not the 90-minute no-history ceiling.
	await expect(weeks.getByText(/ of 1 h 53$/)).toBeVisible();
	// Calibrated history projects a known TSS budget; without it both values stay `--`.
	await expect(weeks.getByText(/Ride · powerTSS\s*[\d.]+\/[\d.]+/).first()).toBeVisible();
	// Supported evidence permits hard sessions in the build phase.
	await expect(weeks.getByText('Ride · hard · planned').first()).toBeVisible();
	await expect(
		weeks.getByText(/at most 5% above the prior four-week envelope/).first()
	).toBeVisible();
	await expect(weeks.getByText(/missing-evidence/)).toHaveCount(0);
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

/** The days, periodization and priority must reach the planner, not just the markup. */
test('creates a plan capped by its days with the selected periodization and goal priority', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	await pickGoal(page, 'Get fitter');
	await planOptions(page, {
		name: 'Priority fondo',
		start: '2026-12-14',
		goal: '2027-03-01',
		choose: [/^Biggest goal/, /^Block/]
	});
	await trainingDays(page, { Monday: 250, Thursday: 250 });
	// Monday can be the longest day; the coach plans it after Thursday each week.
	await page
		.getByRole('group', { name: 'Longest day' })
		.getByRole('radio', { name: 'Monday' })
		.check();
	await expand(page, 'Season details');
	await expect(page.getByLabel('Season summary')).toContainText(/Most per week\s*8 h 20/);

	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	const weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Priority fondo', level: 1 })).toBeVisible();
	// Each day's minutes are a maximum: the week is capped at their 500-minute total.
	await expect(
		weeks.getByText('Weekly volume is capped at 500 minutes by the minutes per training day.')
	).toBeVisible();
	// The marked day reached the planner: its rule and its mark are part of the saved plan.
	await expect(weeks.getByText(/marked one training day \(weekday 1/)).toBeVisible();
	const saved = await page.evaluate(async () => {
		const request = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const read = <T>(value: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				value.onsuccess = () => resolve(value.result);
				value.onerror = () => reject(value.error);
			});
		const plans = await read(
			db.transaction('coaching.plan', 'readonly').objectStore('coaching.plan').getAll()
		);
		db.close();
		return plans;
	});
	expect(saved[0]!.availability).toContainEqual({
		weekday: 1,
		minutes: 250,
		sport: 'ride',
		longest: true
	});
	await expect(weeks.getByText('block phase template')).toBeVisible();
	// Priority A starts the taper fourteen days before the goal, a week earlier than B.
	await expect(
		weeks
			.getByRole('region', { name: 'Week 15 Feb 2027 to 21 Feb 2027' })
			.getByText('taper', { exact: true })
	).toBeVisible();
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('previews FTP only for an explicitly selected test effort on a saved ride', async ({
	page
}) => {
	await page.goto('/activity/test-effort');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		const ride = {
			id: 'test-effort',
			sport: 'ride',
			performance: {
				tss: null,
				loadMethod: 'none',
				powerCurve: [
					{ seconds: 600, value: 280 },
					{ seconds: 1200, value: 240 }
				]
			}
		};
		recordings.put(ride);
		recordings.put({ ...ride, id: 'simulated-effort', simulated: true });
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await page.getByRole('button', { name: 'Charts and tables' }).click();
	await page.getByText('Estimate FTP', { exact: true }).click();
	const effort = page.getByRole('combobox', { name: 'Test', exact: true });
	await expect(effort).toHaveValue('');
	await expect(page.getByText(/^FTP \d+ W/)).toHaveCount(0);
	await effort.selectOption('twenty-minute');
	await page.getByRole('button', { name: 'Estimate', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: /^\s*FTP \d+ W/ })).toContainText(
		'228 W'
	);
	await effort.selectOption('eight-minute');
	await page.getByRole('button', { name: 'Estimate', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: /^\s*FTP --/ })).toContainText('--');
	await page.goto('/activity/test-effort');
	const effortRating = page.getByRole('region', { name: 'How did it feel?' });
	await expect(effortRating).toContainText('Not rated');
	await effortRating.getByRole('button', { name: '7, Very hard' }).click();
	await expect(effortRating).toContainText('7, very hard');
	await page.reload();
	await expect(effortRating).toContainText('7, very hard');
	await page.goto('/activity/simulated-effort');
	await expect(page.getByRole('heading', { name: /simulated/ })).toBeVisible();
	await expect(page.getByRole('region', { name: 'How did it feel?' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Charts and tables' }).click();
	await expect(page.getByRole('region', { name: 'Against your recent best' })).toBeVisible();
	await expect(page.getByText('Estimate FTP', { exact: true })).toHaveCount(0);
});

test('the effort rating outlines a guess from intensity and saves only a tap', async ({ page }) => {
	await page.goto('/activity/tempo-ride');
	await expect(page.getByRole('alert').filter({ hasText: 'Activity not found.' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		// One hour at 72 TSS: intensity factor 0.85, tempo, so 4 on CR-10.
		tx.objectStore('analysis.recordings').put({
			id: 'tempo-ride',
			sport: 'ride',
			recordedAt: Date.UTC(2026, 11, 10, 7),
			durationMinutes: 60,
			tss: 72
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const rating = page.getByRole('region', { name: 'How did it feel?' });
	// The guess is only outlined: nothing is pressed, and nothing is stored by looking at it.
	const guess = rating.getByRole('button', { name: '4, Somewhat hard' });
	await expect(guess).toHaveClass(/guess/);
	await expect(guess).toHaveAttribute('aria-pressed', 'false');
	await page.reload();
	await expect(rating).toContainText('Not rated');
	await guess.click();
	await expect(rating).toContainText('4, somewhat hard');
	await page.reload();
	await expect(guess).toHaveAttribute('aria-pressed', 'true');
});

test('records the recommended session and shows completion with its review after reload', async ({
	page
}) => {
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page);
	await page.reload();

	await todayCard(page).getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	const planned = plannedStart(page).locator('xpath=ancestor::*[@role="listitem"]');
	await expect(planned).toContainText('30 min');
	// A planned session cannot be simulated.
	await openOptions(page);
	await expect(page.getByRole('checkbox', { name: 'Simulator' })).toHaveCount(0);
	await closeOptions(page);
	await plannedStart(page).click();
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	let weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · easy · completed')).toBeVisible();
	const history = historyOf(weeks);
	await expect(history.getByText('Session reviewed', { exact: true })).toBeVisible();
	await expect(history).toContainText(/linked-session-completed: The linked recording/);
	const comparison = history.getByRole('table', { name: 'Planned vs. recorded' });
	await expect(comparison.getByRole('row', { name: /Duration/ }).getByRole('cell')).toHaveText([
		'30 min',
		/^\d+(?:[.,]\d+)? min$/
	]);
	await expect(
		comparison.getByRole('row', { name: /Training stress/ }).getByRole('cell')
	).toHaveText(['--', '--']);
	await expect(todayCard(page).getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
	await closeSheets(page);
	await page.reload();
	weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · easy · completed')).toBeVisible();
	await expect(historyOf(weeks).getByText('Session reviewed', { exact: true })).toBeVisible();
	await expect(historyOf(weeks).getByRole('table', { name: 'Planned vs. recorded' })).toBeVisible();
	await closeSheets(page);
	await todayCard(page).getByRole('button', { name: 'See the ride' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);
});

test('local evidence changes today’s guidance and a saved ride automatically rechecks the plan', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, false, true);
	await page.reload();

	const card = todayCard(page);
	// The hard session is held back for missing evidence: the card says "Not today" and its
	// note says why (the old page showed heading "Rest" with the rule id instead).
	await expect(card.getByRole('heading', { name: 'Not today' })).toBeVisible();
	await expect(card).toContainText('No rides recorded yet, so no hard ride today.');
	await card.getByRole('button', { name: 'Open the workout' }).click();
	await expect(page).toHaveURL(/\/workout\//);
	await page.goBack();
	await expect(card.getByRole('heading', { name: 'Not today' })).toBeVisible();
	let weeks = await showPlan(page);
	await expect(weeks.getByText('Ride · hard · planned')).toBeVisible();
	await expect(historyOf(weeks)).toContainText('conservative-session');
	await closeSheets(page);

	const feel = await openCheckIn(page);
	await feel
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await feel.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(feel).toBeHidden();
	await expect(card.getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	weeks = await showPlan(page);
	await expect(historyOf(weeks)).toContainText('guardrail-soreness');
	await expect(historyOf(weeks)).toContainText(/guardrail-soreness: Soreness 6/);
	await closeSheets(page);

	await page.reload();
	await expect(card.getByRole('heading', { name: 'Easy ride' })).toBeVisible();
	weeks = await showPlan(page);
	await expect(historyOf(weeks)).toContainText('guardrail-soreness');
	await closeSheets(page);

	await card.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await plannedStart(page).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	// A workout counts down what is left; it moves only with recorded time.
	const left = ride.getByText('To go', { exact: true }).locator('..');
	await expect(left).toContainText(/\d+:\d{2}/);
	const atStart = (await left.textContent())!;
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	// A timer wake-up must record a second before saving; no sensor readings are invented.
	await expect(left).not.toHaveText(atStart);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);
	const recordingId = new URL(page.url()).pathname.split('/').at(-1)!;

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	weeks = await showPlan(page);
	let history = historyOf(weeks);
	const automaticCheck = history.getByRole('listitem').filter({
		hasText: 'automatic-session-review:'
	});
	await expect(automaticCheck).toContainText(`latest:review:latest-session:${recordingId}`);
	await expect(automaticCheck).toContainText('No missed sessions were confirmed.');
	await expect(automaticCheck).toContainText('guardrail-soreness:');
	await expect(automaticCheck).toContainText('No hard session is scheduled today.');
	await expect(automaticCheck.getByText('Plan reviewed', { exact: true })).toBeVisible();
	await closeSheets(page);

	await page.reload();
	weeks = await showPlan(page);
	history = historyOf(weeks);
	await expect(weeks.getByText('Ride · easy · completed')).toBeVisible();
	await expect(weeks.getByText('Ride · easy · planned')).toBeVisible();
	await expect(weeks.getByText('Ride · easy · missed')).toHaveCount(0);
	await expect(history).toContainText('reconciled-session');
	await expect(card.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
	await expect(history.getByText('Session reviewed', { exact: true })).toHaveCount(1);
	await expect(automaticCheck).toHaveCount(1);
	await expect(automaticCheck).toContainText('guardrail-soreness:');
	await expect(
		history.getByRole('listitem').filter({ hasText: 'automatic-evidence-check:' })
	).toContainText('guardrail-soreness:');

	const comparison = history.getByRole('table', { name: 'Planned vs. recorded' });
	await expect(
		comparison.getByRole('row', { name: /Training stress/ }).getByRole('cell')
	).toHaveText(['--', '--']);
});

test("today's card prescribes a calibrated library workout and opens it", async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, false, false, 'library:z2_steady_68pct_45min');
	await page.reload();

	// The card names the calibrated library workout it prescribes.
	const card = todayCard(page);
	await expect(card).toContainText('Endurance rolling');
	// The plan sheet links the session to the workout, and the workout opens.
	const weeks = await showPlan(page);
	const workout = weeks.locator('a[href*="/workout/library"]').first();
	await expect(workout).toBeVisible();
	await workout.click();
	await expect(page.getByRole('heading', { name: 'Endurance rolling' })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

/** Add recent rides after the plan exists, so measured volume rises above what it was built on. */
async function seedExtraRides(page: Page) {
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		for (const day of [8, 10])
			recordings.put({
				id: `extra-ride-${day}`,
				sport: 'ride',
				loadMethod: 'powerTSS',
				recordedAt: Date.UTC(2026, 11, day, 10),
				durationMinutes: 150,
				tss: 100,
				thresholds: { ftp: 250 }
			});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	});
}

test('a saved session recalculates the weeks after today from measured training', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedRidingHistory(page);
	await page.reload();

	await pickGoal(page, 'Get fitter');
	await planOptions(page, { name: 'Adaptive fondo', start: '2026-12-12', goal: '2027-02-28' });
	await trainingDays(page, { Monday: 120, Wednesday: 120, Saturday: 120 });
	await page.getByRole('button', { name: 'Create plan' }).click();
	let weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Adaptive fondo', level: 1 })).toBeVisible();
	const firstFullWeek = weeks.getByRole('region', { name: 'Week 19 Dec 2026 to 25 Dec 2026' });
	const before = await firstFullWeek.getByText(/^\d.* of \d/).textContent();
	await closeSheets(page);

	await seedExtraRides(page);
	await page.reload();
	await todayCard(page).getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await plannedStart(page).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	// A workout counts down what is left; it moves only with recorded time.
	const left = ride.getByText('To go', { exact: true }).locator('..');
	await expect(left).toContainText(/\d+:\d{2}/);
	const atStart = (await left.textContent())!;
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(left).not.toHaveText(atStart);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	weeks = await showPlan(page);
	const notice = weeks.getByRole('status').filter({ hasText: 'Replanned' });
	await expect(notice).toContainText('12 Dec 2026');
	await expect(notice).toContainText(/\d+ changes? after today/);
	const history = historyOf(weeks);
	const recalculated = history
		.getByRole('listitem')
		.filter({ has: page.getByText('Plan recalculated', { exact: true }) });
	await expect(recalculated).toHaveCount(1);
	await expect(
		recalculated.getByRole('list', { name: 'Changes' }).getByText(/^Week of 2026-12-19: target/)
	).toBeVisible();
	await expect(recalculated).toContainText('replan-start:');
	await expect(firstFullWeek.getByText(/^\d.* of \d/)).not.toHaveText(before!);
	await closeSheets(page);

	await page.reload();
	weeks = await showPlan(page);
	await expect(weeks.getByRole('status').filter({ hasText: 'Replanned' })).toBeVisible();
	await expect(
		historyOf(weeks)
			.getByRole('listitem')
			.filter({ has: page.getByText('Plan recalculated', { exact: true }) })
	).toHaveCount(1);
	// Today's completed session is kept exactly; nothing is made up.
	await expect(weeks.getByText('Ride · easy · completed')).toBeVisible();
});

test('creates a running plan from saved runs within the 30-day longest run', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		for (const [day, minutes] of [
			[24, 45],
			[28, 60],
			[1, 45],
			[5, 50],
			[10, 45]
		])
			recordings.put({
				id: `history-run-${day}`,
				sport: 'run',
				loadMethod: 'rTSS',
				recordedAt: Date.UTC(2026, day > 20 ? 10 : 11, day, 7),
				durationMinutes: minutes,
				tss: null
			});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();

	await pickGoal(page, 'Get fitter');
	await planOptions(page, { name: 'Spring half', start: '2026-12-14', goal: '2027-03-14' });
	await trainingDays(page, { Tuesday: 60, Saturday: 120 }, 'Run');
	await expand(page, 'Season details');
	const summary = page.getByLabel('Season summary');
	await expect(summary).toContainText(/Recent runs\s*1 h 01 a week/);
	await expect(summary).not.toContainText('Recent rides');

	// Running alone is planned pyramidal until the athlete chooses a shape, which then stays.
	const options = page.getByRole('dialog', { name: 'Options' });
	const shape = (name: RegExp) => options.getByRole('radio', { name });
	await page.getByRole('button', { name: 'Options' }).click();
	await expect(shape(/^Pyramidal/)).toBeChecked();
	await shape(/^Polarized/).check();
	await options.getByRole('button', { name: 'Done' }).click();
	const tuesday = page.getByRole('group', { name: 'Tuesday sport' });
	await tuesday.getByRole('radio', { name: 'Ride' }).check();
	await tuesday.getByRole('radio', { name: 'Run' }).check();
	await page.getByRole('button', { name: 'Options' }).click();
	await expect(shape(/^Polarized/)).toBeChecked();
	await shape(/^Pyramidal/).check();
	await options.getByRole('button', { name: 'Done' }).click();

	await page.getByRole('button', { name: 'Create plan' }).click();
	const weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring half', level: 1 })).toBeVisible();
	await expect(weeks.getByText('Run · easy · planned').first()).toBeVisible();
	await expect(weeks.getByText(/Ride · /)).toHaveCount(0);
	// Uncalibrated running history allows easy runs only.
	await expect(weeks.getByText(/Run · hard/)).toHaveCount(0);
	// No run is longer than 110% of the 60-minute longest run.
	const minutes = await weeks
		.getByRole('region', { name: 'Week 14 Dec 2026 to 20 Dec 2026' })
		.locator('.minutes')
		.allTextContents();
	expect(minutes.length).toBeGreaterThan(0);
	for (const value of minutes) {
		const [, h, m] = /^(?:(\d+) h ?)?(?:(\d+)(?: min)?)?$/.exec(value.trim())!;
		expect(Number(h ?? 0) * 60 + Number(m ?? 0)).toBeLessThanOrEqual(66);
	}
	await expect(
		weeks.getByText(/110% of the longest run of the prior 30 days/).first()
	).toBeVisible();
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

async function seedRuns(page: Page, runs: readonly (readonly [string, number, number])[]) {
	await page.evaluate(async (runs) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		for (const [id, recordedAt, durationMinutes] of runs)
			recordings.put({
				id,
				sport: 'run',
				loadMethod: 'rTSS',
				recordedAt,
				durationMinutes,
				tss: null
			});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		db.close();
	}, runs);
}

test('a recorded planned run is reviewed and recalculates the running plan', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedRuns(
		page,
		[
			[20, 45],
			[24, 60],
			[28, 45],
			[2, 50],
			[6, 45],
			[10, 45]
		].map(([day, minutes]) => [
			`loop-run-${day}`,
			Date.UTC(2026, day > 15 ? 10 : 11, day, 7),
			minutes
		])
	);
	await page.reload();

	await pickGoal(page, 'Get fitter');
	await planOptions(page, { name: 'Run loop', start: '2026-12-12', goal: '2027-03-14' });
	await trainingDays(page, { Tuesday: 60, Thursday: 60, Saturday: 60 }, 'Run');
	await page.getByRole('button', { name: 'Create plan' }).click();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Run loop', level: 1 })).toBeVisible();
	await closeSheets(page);

	// Fresh, longer runs change the measured volume the later weeks are built on.
	await seedRuns(page, [
		['loop-extra-8', Date.UTC(2026, 11, 8, 7), 60],
		['loop-extra-11', Date.UTC(2026, 11, 11, 7), 60]
	]);
	await page.reload();
	await todayCard(page).getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await plannedStart(page).click();
	const live = page.getByRole('region', { name: /^Live / });
	// A workout counts down what is left; it moves only with recorded time.
	const left = live.getByText('To go', { exact: true }).locator('..');
	await expect(left).toContainText(/\d+:\d{2}/);
	const atStart = (await left.textContent())!;
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(left).not.toHaveText(atStart);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	const weeks = await showPlan(page);
	// The saved run is matched to today's planned run by sport, then the plan is recalculated.
	await expect(weeks.getByText('Run · easy · completed')).toBeVisible();
	await expect(weeks.getByRole('status').filter({ hasText: 'Replanned' })).toBeVisible();
	await expect(weeks.getByText(/Ride · /)).toHaveCount(0);
});

test('Coach shows fatigue from every sport and links to it on Athlete', async ({ page }) => {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page);
	// Rides on 8 and 10 December, then a run on the 11th: the run day follows the ride day.
	await seedExtraRides(page);
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		tx.objectStore('analysis.recordings').put({
			id: 'run-11',
			sport: 'run',
			loadMethod: 'rTSS',
			recordedAt: Date.UTC(2026, 11, 11, 7),
			durationMinutes: 45,
			tss: 50
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const plan = await openYourPlan(page);
	const facts = plan.locator('dl.facts');
	// 100 on the 8th and 10th, 50 on the 11th, rest on the 9th and today: fatigue 24, so the ride
	// counts and the rest days decay it instead of restarting it. Form adds every sport's load up.
	await expect(facts.locator('div').filter({ hasText: 'Fatigue' }).locator('dd')).toHaveText('24');
	await expect(facts.locator('div').filter({ hasText: 'Form' }).locator('dd')).toHaveText('−19');
	await closeSheets(page);
	await page.goto('/athlete');
	await expect(page).toHaveURL(/\/athlete$/);
	// The region moved: "Not medical advice" stands under the zones table of Your body.
	await expect(page.getByRole('region', { name: 'Training zones' })).toContainText(
		'Not medical advice'
	);
});

test('Coach shows heart rate against your usual and long-ride decoupling, for information', async ({
	page
}) => {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page);
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const store = tx.objectStore('analysis.recordings');
		// Usual heart rate = 60 + 0.4 x watts; the last three rides run 6 bpm above it.
		const ride = (id: string, day: number, offset: number, minutes = 60, decoupling = 2) =>
			store.put({
				id,
				sport: 'ride',
				recordedAt: Date.UTC(2026, 10, day, 7),
				durationMinutes: minutes,
				performance: {
					tss: null,
					loadMethod: 'none',
					decoupling,
					hrPower: [150, 180, 210, 240].map((w) => ({ watts: w, hr: 60 + 0.4 * w + offset }))
				}
			});
		ride('usual-1', 1, 0);
		ride('usual-2', 8, 0);
		ride('warm-1', 28, 6);
		ride('warm-2', 29, 6);
		ride('warm-3', 30, 6, 120, 3.4);
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const heart = await openPlanRow(page, 'Heart rate', 'Heart rate');
	await expect(heart.getByText('Ride heart rate vs usual')).toBeVisible();
	await expect(heart.getByText('+6 bpm')).toBeVisible();
	await expect(heart.getByText('Last 3 at least 5 bpm above')).toBeVisible();
	await expect(heart.getByText('Ride decoupling')).toBeVisible();
	await expect(heart.getByText('30 Nov 2026 · 2 h · under 5%')).toBeVisible();
});

test('Coach links to Athlete when a threshold estimate moved, without saving it', async ({
	page
}) => {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page);
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction(['analysis.recordings', 'analysis.thresholds'], 'readwrite');
		tx.objectStore('analysis.thresholds').put({
			id: 'ride:2026-10-01',
			sport: 'ride',
			effectiveFrom: Date.UTC(2026, 9, 1),
			ftp: 280,
			paceSeconds: null,
			hr: null,
			enteredAt: 0
		});
		// 95% of a 260 W 20-minute best is 247 W, more than 2% under the saved 280 W.
		tx.objectStore('analysis.recordings').put({
			id: 'best-20',
			sport: 'ride',
			recordedAt: Date.UTC(2026, 11, 2, 7),
			durationMinutes: 60,
			performance: { tss: null, loadMethod: 'none', powerCurve: [{ seconds: 1200, value: 260 }] }
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const heart = await openPlanRow(page, 'Heart rate', 'Heart rate');
	const link = heart.getByRole('link', { name: 'New estimate: Ride FTP 247 W' });
	await expect(link).toBeVisible();
	await link.click();
	await expect(page).toHaveURL(/\/athlete$/);
	await expect(page.getByRole('region', { name: 'Training thresholds' })).toContainText('280 W');
});

/**
 * The setup draws the season its answers would generate, from the planner in its worker,
 * redraws it as they change and saves nothing until Create plan.
 */
test('previews the season live from the answers without saving a plan', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	const planned = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await pickGoal(page, 'Get fitter');
	await planOptions(page, { start: '2026-12-14', goal: '2027-03-01' });
	await trainingDays(page, { Tuesday: 60, Saturday: 120 });
	// The preview runs the real planner off the main thread, as generation does.
	await planned;
	await expect(
		page.getByRole('img', { name: /^Season climb: 11 weeks, biggest week/ })
	).toBeVisible();
	await expect(page.getByRole('status').filter({ hasText: 'Biggest week' })).toBeVisible();
	await expect(dayButton(page, 'Saturday')).toHaveAccessibleName(/^Saturday, (long|easy|hard), /);

	await expand(page, 'Season details');
	const weeks = page.getByRole('table', { name: 'Weeks' });
	await expect(weeks.getByRole('row')).toHaveCount(12);
	await expect(weeks.getByRole('cell', { name: 'Taper' })).toHaveCount(1);
	await planOptions(page, { choose: [/^Biggest goal/] });
	await expect(weeks.getByRole('cell', { name: 'Taper' })).toHaveCount(2);
	// Without saved history the planner starts conservatively, and the preview says so.
	await expect(
		page.getByRole('listitem').filter({ hasText: /starting ceiling of 90/ })
	).toBeVisible();
	await expect(page.getByLabel('Season summary')).toContainText(/Confidence\s*low/);
	await weeks.getByRole('button', { name: 'Scheduled (min)' }).click();
	await expect(weeks.getByRole('columnheader', { name: 'Scheduled (min)' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);

	// An answer that cannot be planned is named, and there is nothing to create.
	await dayMinutes(page, 'Tuesday').fill('');
	await expect(page.getByRole('status').filter({ hasText: 'Tuesday: enter' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Create plan' })).toBeDisabled();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	// A preview is never a plan: reloading still offers the setup.
	await page.reload();
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
});

/**
 * A saved plan can change its goal and days: the setup starts from the saved plan, and the
 * replacement starts tomorrow, says which plan it replaces, and is the one the coach shows.
 */
test('changes the goal and training days of a saved plan', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await pickGoal(page, 'Get fitter');
	await planOptions(page, { name: 'First fondo', goal: '2027-02-28' });
	await trainingDays(page, { Monday: 60, Saturday: 120 });
	await page.getByRole('button', { name: 'Create plan' }).click();
	await expect(todayCard(page)).toBeVisible();

	// "Your plan" › "Change goal or days" closes the sheets and shows the setup as a page.
	await openYourPlan(page);
	await sheet(page, 'Your plan').getByRole('button', { name: 'Change goal or days' }).click();
	const change = page.getByRole('region', { name: 'Change goal or days' });
	await expect(change).toBeVisible();
	// The setup opens on the saved plan's days; its other answers are in the options.
	await expect(dayMinutes(change, 'Saturday')).toHaveValue('120');
	await change.getByRole('button', { name: 'Options' }).click();
	const options = change.getByRole('dialog', { name: 'Options' });
	await expect(options.getByLabel('Goal name')).toHaveValue('First fondo');
	await expect(options.getByLabel('Start date')).toHaveValue('2026-12-13');
	await expect(options.getByRole('radio', { name: /^Important/ })).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(options).toBeHidden();
	await planOptions(change, { name: 'Spring fondo', goal: '2027-03-21' });
	await trainingDays(change, { Wednesday: 60, Saturday: 120 });
	await change.getByRole('button', { name: 'Change plan' }).click();

	const weeks = await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring fondo', level: 1 })).toBeVisible();
	await expect(historyOf(weeks)).toContainText(/Replaces plan \S+First%20fondo from 2026-12-13/);
	await closeSheets(page);
	await page.reload();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring fondo', level: 1 })).toBeVisible();
	await closeSheets(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('resets every coaching plan after exact typed confirmation and keeps activities', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, true);
	await page.reload();
	await expect(todayCard(page)).toBeVisible();

	const reset = await openPlanRow(page, 'Reset plan', 'Reset plan');
	const button = reset.getByRole('button', { name: 'Reset plan', exact: true });
	const confirmation = reset.getByLabel('Type RESET to confirm');
	await button.click();
	await expect(reset.getByRole('alert')).toHaveText('Type RESET to reset the coaching plan.');
	await confirmation.fill('reset');
	await button.click();
	await expect(reset.getByRole('alert')).toHaveText('Type RESET to reset the coaching plan.');
	await expect(page.getByRole('heading', { name: 'latest fondo', level: 1 })).toBeVisible();

	await confirmation.fill('RESET');
	await button.click();
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await expect(
		page.getByText(
			'Removed 2 coaching plans and the saved history. Activities, thresholds and settings were kept.',
			{ exact: true }
		)
	).toBeVisible();

	const counts = await page.evaluate(async () => {
		const openRequest = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			openRequest.onsuccess = () => resolve(openRequest.result);
			openRequest.onerror = () => reject(openRequest.error);
		});
		const tx = db.transaction(['coaching.plan', 'coaching.audit', 'analysis.recordings']);
		const count = (store: string) =>
			new Promise<number>((resolve, reject) => {
				const request = tx.objectStore(store).count();
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		const [plans, audits, recordings] = await Promise.all([
			count('coaching.plan'),
			count('coaching.audit'),
			count('analysis.recordings')
		]);
		db.close();
		return { plans, audits, recordings };
	});
	expect(counts).toEqual({ plans: 0, audits: 0, recordings: 1 });
	await page.reload();
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('says so when activities cannot be read, instead of showing a road without them', async ({
	page
}) => {
	await page.addInitScript(() => {
		const getAll = IDBObjectStore.prototype.getAll;
		IDBObjectStore.prototype.getAll = function (...args) {
			// The activities, and the summaries of them that pages read first.
			const unreadable = ['analysis.recordings', 'analysis.digests'].includes(this.name);
			if (unreadable && sessionStorage.getItem('unreadable'))
				throw new Error('Activities are unreadable.');
			return getAll.apply(this, args as Parameters<typeof getAll>);
		};
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeAttached();
	await seedPlans(page);

	await page.evaluate(() => sessionStorage.setItem('unreadable', 'yes'));
	await page.reload();
	// Coach's own message; the app's banner about background work is there as well.
	const message = page
		.getByRole('alert')
		.filter({ hasText: 'Activities are unreadable.', hasNotText: 'Background work failed' });
	await expect(message).toBeVisible();
	await expect(todayCard(page)).toHaveCount(0);

	await page.evaluate(() => sessionStorage.removeItem('unreadable'));
	await page.reload();
	await expect(todayCard(page)).toBeVisible();
	await expect(message).toHaveCount(0);
});
