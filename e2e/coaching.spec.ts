// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';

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

/** Open one collapsed Coach section by its summary, leaving an open one as it is. */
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

/** The saved plan, its audit and the replanning forms sit behind two collapsed sections. */
async function showPlan(page: Page) {
	await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
	await expand(page, 'Why');
	await expand(page, 'Missed sessions');
	await expand(page, 'Full plan');
}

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
	await showPlan(page);

	await expect(page.getByRole('heading', { name: 'latest fondo' })).toBeVisible();
	await expect(
		page.getByText("Today's recommendation is the planned easy workout easy-30 (30 minutes).", {
			exact: true
		})
	).toBeVisible();
	await expect(
		page
			.getByRole('region', { name: 'Today', exact: true })
			.getByText('missing-or-limited-evidence', {
				exact: true
			})
	).toBeVisible();
	await expect(page.getByText('TSS --').first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeVisible();
	await expect(page.getByText('Latest plan saved for the upcoming fondo.')).toBeVisible();
	await page.getByRole('checkbox', { name: 'Confirm missed Ride session on 2026-12-11' }).check();
	await expect(page.getByRole('button', { name: 'Adapt plan' })).toBeDisabled();
	await page.getByRole('checkbox', { name: 'I missed these' }).check();
	await expect(page.getByRole('button', { name: 'Adapt plan' })).toBeEnabled();
	await page.getByRole('button', { name: 'Adapt plan' }).click();
	await expect(page.getByRole('status').getByText('Plan adapted.')).toBeVisible();
	await expect(page.getByText('Ride · easy · missed')).toBeVisible();
	await expect(page.getByText(/missed-session-no-make-up/)).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('reviews measured training load without confirming a missed session', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, true);
	await page.reload();
	await showPlan(page);

	await expect(page.getByText('Ride · hard · planned')).toBeVisible();
	const review = page.getByRole('region', { name: 'Review load' });
	await review.getByRole('button', { name: 'Review', exact: true }).click();
	await expect(review.getByRole('status')).toContainText('Plan updated.');
	// The guardrail run fills the road report: one sign per check, unknown never shown as clear.
	await expect(page.getByRole('heading', { name: /^Road report: \d+ clear/ })).toBeVisible();
	await expect(page.getByText('cannot be checked', { exact: true }).first()).toBeVisible();
	// The season is drawn as a climb with today's week marked, and its table holds the same weeks.
	await expect(
		page.getByRole('img', { name: /^1 week, highest .* You are in week 1\.$/ })
	).toBeVisible();
	await page.getByText('Table', { exact: true }).click();
	await expect(page.locator('tr[aria-current="date"]')).toHaveCount(1);
	// A calibrated easy library ride fits the same minutes, so the hard session is replaced.
	await expect(page.getByRole('heading', { name: 'Ride · easy' })).toBeVisible();
	await expect(page.getByText('Ride · hard · planned')).toHaveCount(0);
	await expect(
		page.getByText(/guardrail-high-zone-time: Saved sessions show at least 25 minutes/).first()
	).toBeVisible();

	await page.clock.setFixedTime(new Date('2026-12-12T12:01:00Z'));
	await page.reload();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Ride · easy' })).toBeVisible();
	await review.getByRole('button', { name: 'Review', exact: true }).click();
	await expect(review.getByRole('status')).toContainText('No plan changes.');
	await expect(page.getByText('Plan reviewed', { exact: true })).toBeVisible();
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
	await showPlan(page);

	await expect(page.getByText('Ride · hard · planned')).toBeVisible();
	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	await expect(wellness.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
	await wellness
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await wellness.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(wellness.getByRole('status')).toHaveText('Saved.');
	await expect(page.getByRole('heading', { name: 'Ride · easy' })).toBeVisible();
	await expect(page.getByText('Ride · hard · planned')).toHaveCount(0);
	await expect(page.getByText(/automatic-evidence-check/).first()).toBeVisible();
	await expect(page.getByText(/guardrail-soreness:/).first()).toBeVisible();

	const coverage = page.getByRole('region', { name: 'Complete recording history' });
	await expect(coverage.getByText('--', { exact: true })).toBeVisible();
	await coverage.getByLabel('Since', { exact: true }).fill('2026-12-01');
	await coverage
		.getByRole('checkbox', { name: /Every session since then is recorded here/ })
		.check();
	await coverage.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(coverage.getByText('Saved.')).toBeVisible();

	await page.reload();
	await showPlan(page);
	await expect(
		page
			.getByRole('group', { name: 'How sore are your muscles?' })
			.getByRole('radio', { name: '6 of 7' })
	).toBeChecked();
	await expect(
		page.getByRole('region', { name: 'Complete recording history' }).getByText('2026-12-01')
	).toBeVisible();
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
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Winter fondo' })).toBeVisible();
	const prescribed = page.getByRole('link', { name: /^Workout / }).first();
	await expect(prescribed).toBeVisible();
	expect(await prescribed.getAttribute('href')).toMatch(/^\/workout\/library(:|%3A)/);
	await expect(page.getByText('Plan created', { exact: true })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	await page.reload();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Winter fondo' })).toBeVisible();
	await expect(page.getByText('Plan created', { exact: true })).toBeVisible();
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
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'History fondo' })).toBeVisible();
	// The first week starts at the measured weekly volume, not the 90-minute no-history ceiling.
	await expect(page.getByText(/\d+\/113 min/)).toBeVisible();
	// Calibrated history projects a known TSS budget; without it both values stay `--`.
	await expect(page.getByText(/Ride · powerTSS\s*[\d.]+\/[\d.]+/).first()).toBeVisible();
	// Supported evidence permits hard sessions in the build phase.
	await expect(page.getByText('Ride · hard · planned').first()).toBeVisible();
	await expect(page.getByText(/at most 5% above the prior four-week envelope/)).toBeVisible();
	await expect(page.getByText(/missing-evidence/)).toHaveCount(0);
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
	await expand(page, 'Season details');
	await expect(page.getByLabel('Season summary')).toContainText(/Most per week\s*8 h 20/);

	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Priority fondo' })).toBeVisible();
	// Each day's minutes are a maximum: the week is capped at their 500-minute total.
	await expect(
		page.getByText('Weekly volume is capped at 500 minutes by the minutes per training day.')
	).toBeVisible();
	await expect(page.getByText('block phase template')).toBeVisible();
	// Priority A starts the taper fourteen days before the goal, a week earlier than B.
	await expect(
		page
			.getByRole('region', { name: 'Week 2027-02-15 to 2027-02-21' })
			.getByText('taper', { exact: true })
	).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('previews bounded ramp steps without requiring a plan or saving settings', async ({
	page
}) => {
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await expand(page, 'Ramp test');
	await page.getByText('Ramp test preview', { exact: true }).click();
	await page.getByLabel('FTP (W)').fill('250');
	await page.getByLabel('Max (W)').fill('115');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(
		page.locator('details').filter({ hasText: 'Ramp test preview' }).getByRole('alert')
	).toContainText('does not allow a warm-up and an effort');
	await page.getByLabel('Max (W)').fill('130');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const steps = page.getByRole('list', { name: 'Ramp steps' });
	await expect(steps.getByRole('listitem')).toHaveText([
		'Warm-up: 5 min at 115 W',
		'Effort: 1 min at 130 W'
	]);
	await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('ramp-lite');
	await expect(steps).toHaveCount(0);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(steps.getByRole('listitem')).toHaveText([
		'Warm-up: 5 min at 115 W',
		'Effort: 1 min at 123 W',
		'Effort: 1 min at 130 W'
	]);
	await page.reload();
	await expand(page, 'Ramp test');
	await page.getByText('Ramp test preview', { exact: true }).click();
	await expect(page.getByLabel('FTP (W)')).toHaveValue('');
	await expect(steps).toHaveCount(0);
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

	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await expect(page.getByText('easy-30', { exact: true })).toBeVisible();
	await expect(page.getByText('30 min planned')).toBeVisible();
	await expect(page.getByLabel('Sensor source')).toHaveCount(0);
	await page.getByRole('button', { name: 'Start ride' }).click();
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	await expect(page.getByText('Ride · easy · completed')).toBeVisible();
	await expect(page.getByText('Session reviewed', { exact: true })).toBeVisible();
	await expect(page.getByText(/linked-session-completed: The linked recording/)).toBeVisible();
	const comparison = page.getByRole('table', { name: 'Planned vs. recorded' });
	await expect(comparison.getByRole('row', { name: /Duration/ }).getByRole('cell')).toHaveText([
		'30 min',
		/^\d+(?:[.,]\d+)? min$/
	]);
	await expect(
		comparison.getByRole('row', { name: /Training stress/ }).getByRole('cell')
	).toHaveText(['--', '--']);
	await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
	await page.reload();
	await showPlan(page);
	await expect(page.getByText('Ride · easy · completed')).toBeVisible();
	await expect(page.getByText('Session reviewed', { exact: true })).toBeVisible();
	await expect(comparison).toBeVisible();
});

test('local evidence changes today’s guidance and a saved ride automatically rechecks the plan', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
	await seedPlans(page, false, true);
	await page.reload();
	await showPlan(page);

	const today = page.getByRole('region', { name: 'Today', exact: true });
	await expect(today.getByRole('heading', { name: 'Rest', exact: true })).toBeVisible();
	await expect(today.getByText('conservative-session', { exact: true })).toBeVisible();
	await expect(page.getByText('Ride · hard · planned')).toBeVisible();

	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	await wellness
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await wellness.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(wellness.getByRole('status')).toHaveText('Saved.');
	await expect(today.getByRole('heading', { name: 'Ride · easy' })).toBeVisible();
	await expect(today.getByText('guardrail-soreness', { exact: true })).toBeVisible();
	await expect(today.getByText(/Reported soreness is at least 6/)).toBeVisible();

	await page.reload();
	await expect(today.getByRole('heading', { name: 'Ride · easy' })).toBeVisible();
	await expand(page, 'Why');
	await expect(today.getByText('guardrail-soreness', { exact: true })).toBeVisible();
	await today.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start ride' }).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	// During a workout the panel shows no status row; the clock at zero says it records.
	await expect(ride).toContainText(/Elapsed\s*0:00/);
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	// A timer wake-up must record a second before saving; no sensor readings are invented.
	await expect(ride).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);
	const recordingId = new URL(page.url()).pathname.split('/').at(-1)!;

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	const history = page.getByRole('region', { name: 'History', exact: true });
	const automaticCheck = history.getByRole('listitem').filter({
		hasText: 'automatic-session-review:'
	});
	await expect(automaticCheck).toContainText(`latest:review:latest-session:${recordingId}`);
	await expect(automaticCheck).toContainText('No missed sessions were confirmed.');
	await expect(automaticCheck).toContainText('guardrail-soreness:');
	await expect(automaticCheck).toContainText('No eligible hard session remained to change.');
	await expect(automaticCheck.getByText('Plan reviewed', { exact: true })).toBeVisible();

	await page.reload();
	await showPlan(page);
	await expect(page.getByText('Ride · easy · completed')).toBeVisible();
	await expect(page.getByText('Ride · easy · planned')).toBeVisible();
	await expect(page.getByText('Ride · easy · missed')).toHaveCount(0);
	await expect(today.getByText('reconciled-session', { exact: true })).toBeVisible();
	await expect(today.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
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

	const today = page.getByRole('region', { name: 'Today', exact: true });
	const workout = today.getByRole('link', { name: 'Endurance (45min)' });
	await expect(workout).toBeVisible();
	await workout.click();
	await expect(page.getByRole('heading', { name: 'Endurance (45min)' })).toBeVisible();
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
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Adaptive fondo' })).toBeVisible();
	const firstFullWeek = page.getByRole('region', { name: 'Week 2026-12-19 to 2026-12-25' });
	const before = await firstFullWeek.getByText(/\d+\/\d+ min/).textContent();

	await seedExtraRides(page);
	await page.reload();
	const today = page.getByRole('region', { name: 'Today', exact: true });
	await today.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start ride' }).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	// During a workout the panel shows no status row; the clock at zero says it records.
	await expect(ride).toContainText(/Elapsed\s*0:00/);
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(ride).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	const notice = page.getByRole('status').filter({ hasText: 'Replanned' });
	await expect(notice).toContainText('2026-12-12');
	await expect(notice).toContainText(/\d+ changes? after today/);
	const history = page.getByRole('region', { name: 'History', exact: true });
	const recalculated = history
		.getByRole('listitem')
		.filter({ has: page.getByText('Plan recalculated', { exact: true }) });
	await expect(recalculated).toHaveCount(1);
	await expect(
		recalculated.getByRole('list', { name: 'Changes' }).getByText(/^Week of 2026-12-19: target/)
	).toBeVisible();
	await expect(recalculated).toContainText('replan-start:');
	await expect(firstFullWeek.getByText(/\d+\/\d+ min/)).not.toHaveText(before!);

	await page.reload();
	await showPlan(page);
	await expect(notice).toBeVisible();
	await expect(recalculated).toHaveCount(1);
	// Today's completed session is kept exactly; nothing is made up.
	await expect(page.getByText('Ride · easy · completed')).toBeVisible();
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
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring half' })).toBeVisible();
	await expect(page.getByText('Run · easy · planned').first()).toBeVisible();
	await expect(page.getByText(/Ride · /)).toHaveCount(0);
	// Uncalibrated running history allows easy runs only.
	await expect(page.getByText('Run · hard session, planned')).toHaveCount(0);
	// No run is longer than 110% of the 60-minute longest run.
	const minutes = await page
		.getByRole('region', { name: 'Week 2026-12-14 to 2026-12-20' })
		.locator('.minutes')
		.allTextContents();
	expect(minutes.length).toBeGreaterThan(0);
	for (const value of minutes) expect(Number.parseInt(value)).toBeLessThanOrEqual(66);
	await expect(
		page.getByText(/110% of the longest run of the prior 30 days/).first()
	).toBeVisible();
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
	await expect(page.getByRole('heading', { name: 'Run loop' })).toBeVisible();

	// Fresh, longer runs change the measured volume the later weeks are built on.
	await seedRuns(page, [
		['loop-extra-8', Date.UTC(2026, 11, 8, 7), 60],
		['loop-extra-11', Date.UTC(2026, 11, 11, 7), 60]
	]);
	await page.reload();
	const today = page.getByRole('region', { name: 'Today', exact: true });
	await today.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start ride' }).click();
	const live = page.getByRole('region', { name: /^Live / });
	// During a workout the panel shows no status row; the clock at zero says it records.
	await expect(live).toContainText(/Elapsed\s*0:00/);
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(live).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	// The saved run is matched to today's planned run by sport, then the plan is recalculated.
	await expect(page.getByText('Run · easy · completed')).toBeVisible();
	await expect(page.getByRole('status').filter({ hasText: 'Replanned' })).toBeVisible();
	await expect(page.getByText(/Ride · /)).toHaveCount(0);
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
	const summary = page.getByRole('region', { name: 'Where you stand' });
	await expect(summary).toContainText(/\d/);
	// 100 on the 8th and 10th, 50 on the 11th, rest on the 9th and today: fatigue 24, so the ride
	// counts and the rest days decay it instead of restarting it.
	const tiles = summary.getByRole('definition');
	await expect(tiles.nth(1)).toHaveText('24');
	await expect(summary).toContainText(/\(TSB -19\)/);
	await page.goto('/athlete');
	await expect(page).toHaveURL(/\/athlete$/);
	await expect(
		page.getByRole('region', { name: 'Fitness, fatigue and form', exact: true })
	).toContainText('not medical advice');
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
	const summary = page.getByRole('region', { name: 'Where you stand' });
	await expect(summary.getByText('Ride heart rate vs usual')).toBeVisible();
	await expect(summary.getByText('+6 bpm')).toBeVisible();
	await expect(summary.getByText('Last 3 at least 5 bpm above')).toBeVisible();
	await expect(summary.getByText('Ride decoupling')).toBeVisible();
	await expect(summary.getByText('2026-11-30 · 2 h 00 · under 5%')).toBeVisible();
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
	const summary = page.getByRole('region', { name: 'Where you stand' });
	const link = summary.getByRole('link', { name: 'New estimate: Ride FTP 247 W' });
	await expect(link).toBeVisible();
	await link.click();
	await expect(page).toHaveURL(/\/athlete$/);
	await expect(page.getByRole('region', { name: 'Ride thresholds today' })).toContainText('280 W');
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
	await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();

	await expand(page, 'Change goal or days');
	const change = page.locator('details').filter({ has: page.getByText('Change goal or days') });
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

	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring fondo' })).toBeVisible();
	await expect(page.getByText(/Replaces plan \S+First%20fondo from 2026-12-13/)).toBeVisible();
	await page.reload();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring fondo' })).toBeVisible();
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
	await showPlan(page);
	await expand(page, 'Reset coaching plan');

	const reset = page.getByRole('region', { name: 'Reset coaching plan', exact: true });
	const button = reset.getByRole('button', { name: 'Reset plan', exact: true });
	const confirmation = reset.getByLabel('Type RESET to confirm');
	await button.click();
	await expect(reset.getByRole('alert')).toHaveText('Type RESET to reset the coaching plan.');
	await confirmation.fill('reset');
	await button.click();
	await expect(reset.getByRole('alert')).toHaveText('Type RESET to reset the coaching plan.');
	await expect(page.getByRole('heading', { name: 'latest fondo' })).toBeVisible();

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
