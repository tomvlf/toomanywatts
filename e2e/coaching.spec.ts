// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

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

/** The saved plan, its audit and the replanning forms sit behind two collapsed sections. */
async function showPlan(page: Page) {
	await expect(page.getByRole('heading', { name: "Today's recommendation" })).toBeVisible();
	await expand(page, 'Missed sessions and replanning');
	await expand(page, 'Whole plan and audit');
}

/** Move the three-step plan form forward with the visible Next button. */
async function nextStep(page: Page, step: 2 | 3) {
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByText(new RegExp(`^Step ${step} of 3`))).toBeVisible();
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
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();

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
			.getByRole('region', { name: "Today's recommendation" })
			.getByText('missing-or-limited-evidence', {
				exact: true
			})
	).toBeVisible();
	await expect(page.getByText('TSS --').first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Decision and plan history' })).toBeVisible();
	await expect(page.getByText('Latest plan saved for the upcoming fondo.')).toBeVisible();
	await page.getByRole('checkbox', { name: 'Confirm missed Ride session on 2026-12-11' }).check();
	await expect(page.getByRole('button', { name: 'Adapt plan' })).toBeDisabled();
	await page.getByRole('checkbox', { name: 'I confirm these sessions were missed.' }).check();
	await expect(page.getByRole('button', { name: 'Adapt plan' })).toBeEnabled();
	await page.getByRole('button', { name: 'Adapt plan' }).click();
	await expect(
		page
			.getByRole('status')
			.getByText('Plan adapted. See the decision and plan history for the reasons.')
	).toBeVisible();
	await expect(page.getByText('Ride · easy session, missed')).toBeVisible();
	await expect(page.getByText(/missed-session-no-make-up/)).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('reviews measured training load without confirming a missed session', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedPlans(page, true);
	await page.reload();
	await showPlan(page);

	await expect(page.getByText('Ride · hard session, planned')).toBeVisible();
	const review = page.getByRole('region', { name: 'Review training load' });
	await review.getByRole('button', { name: 'Review training load' }).click();
	await expect(review.getByRole('status')).toContainText('Plan updated.');
	// The guardrail run fills the road report: one sign per check, unknown never shown as clear.
	await expect(page.getByRole('heading', { name: /^Road report: \d+ clear/ })).toBeVisible();
	await expect(page.getByText('cannot be checked', { exact: true }).first()).toBeVisible();
	// The season is drawn as a climb with today's week marked, and its table holds the same weeks.
	await expect(
		page.getByRole('img', { name: /^1 week, highest .* You are in week 1\.$/ })
	).toBeVisible();
	await page.getByText('Every week of the climb as a table').click();
	await expect(page.locator('tr[aria-current="date"]')).toHaveCount(1);
	// A calibrated easy library ride fits the same minutes, so the hard session is replaced.
	await expect(page.getByRole('heading', { name: 'Ride · Planned easy session' })).toBeVisible();
	await expect(page.getByText('Ride · hard session, planned')).toHaveCount(0);
	await expect(
		page.getByText(/guardrail-high-zone-time: Saved sessions show at least 25 minutes/).first()
	).toBeVisible();

	await page.clock.setFixedTime(new Date('2026-12-12T12:01:00Z'));
	await page.reload();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Ride · Planned easy session' })).toBeVisible();
	await review.getByRole('button', { name: 'Review training load' }).click();
	await expect(review.getByRole('status')).toContainText('Review saved. No plan changes.');
	await expect(page.getByText('Plan reviewed', { exact: true })).toBeVisible();
});

test('a sore wellness check-in withholds today’s hard session and the history says why', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.clock.setFixedTime(new Date('2026-12-12T07:00:00Z'));
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedPlans(page, false, true);
	await page.reload();
	await showPlan(page);

	await expect(page.getByText('Ride · hard session, planned')).toBeVisible();
	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	await expect(wellness.getByRole('button', { name: 'Save check-in' })).toBeDisabled();
	await wellness
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await wellness.getByRole('button', { name: 'Save check-in' }).click();
	await expect(wellness.getByRole('status')).toHaveText(
		'Check-in saved. Coach rechecked today’s session.'
	);
	await expect(page.getByRole('heading', { name: 'Ride · Planned easy session' })).toBeVisible();
	await expect(page.getByText('Ride · hard session, planned')).toHaveCount(0);
	await expect(page.getByText(/automatic-evidence-check/).first()).toBeVisible();
	await expect(page.getByText(/guardrail-soreness:/).first()).toBeVisible();

	const coverage = page.getByRole('region', { name: 'Complete recording history' });
	await expect(coverage.getByText('No statement yet.', { exact: false })).toBeVisible();
	await coverage.getByLabel('Recording everything since').fill('2026-12-01');
	await coverage
		.getByRole('checkbox', { name: /every training session I’ve done is recorded in this app/ })
		.check();
	await coverage.getByRole('button', { name: 'Save statement' }).click();
	await expect(coverage.getByText('Statement saved. Coach rechecked your plan.')).toBeVisible();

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

	await page.goto('/coach');
	await page.getByLabel('Goal name').fill('Winter fondo');
	await page.getByLabel('Start date (UTC)').fill('2026-12-14');
	await page.getByLabel('Goal date (UTC)').fill('2027-02-28');
	await nextStep(page, 2);
	await page.getByLabel('Monday', { exact: true }).fill('45');
	await nextStep(page, 3);
	await expect(page.getByText(/45 minutes available per week.*45 minutes higher/)).toBeVisible();
	await expect(page.getByText(/Recent training volume is unknown/)).toBeVisible();
	await page.getByRole('button', { name: 'Back' }).click();
	await page.getByLabel('Wednesday', { exact: true }).fill('45');
	await nextStep(page, 3);
	await expect(
		page.getByText(/90 minutes available per week.*fits the time you entered/)
	).toBeVisible();
	await page.getByRole('button', { name: 'Back' }).click();
	await page.getByLabel('Wednesday', { exact: true }).clear();
	await nextStep(page, 3);
	await expect(page.getByText(/45 minutes available per week.*45 minutes higher/)).toBeVisible();
	// Before the calibrated library ever loaded, only built-ins exist and none fits 45 minutes.
	await page.route('**/workouts/index.json.gz', (route) => route.abort());
	// Waiting for the worker itself ensures the browser cannot silently plan on the UI thread.
	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	await expect(
		page.getByRole('region', { name: 'Create your plan in three steps' }).getByRole('alert')
	).toContainText('No complete easy workout fits');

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
 * Real saved riding history must reach the generated plan: the form states the
 * measured weekly average, the plan starts from it instead of the no-history
 * ceiling, projected TSS comes from saved load, and hard work is allowed.
 */
test('generates a plan from saved riding history instead of assuming none', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedRidingHistory(page);
	await page.reload();

	await page.getByLabel('Goal name').fill('History fondo');
	await page.getByLabel('Start date (UTC)').fill('2026-12-14');
	await page.getByLabel('Goal date (UTC)').fill('2027-02-28');
	await nextStep(page, 2);
	await page.getByLabel('Monday', { exact: true }).fill('120');
	await page.getByLabel('Thursday', { exact: true }).fill('120');
	await nextStep(page, 3);
	await page.getByLabel('Weekly training limit (minutes)').fill('240');
	await expect(
		page.getByText(/240 minutes available per week.*fits the time you entered/)
	).toBeVisible();
	await expect(
		page.getByText(
			'Your saved rides average 150 minutes per week over the last four weeks; longest in 30 days: 150 minutes.'
		)
	).toBeVisible();
	await expect(
		page.getByText('Your training limit is 90 minutes above your recent weekly average')
	).toBeVisible();

	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'History fondo' })).toBeVisible();
	// The first week starts at the measured weekly volume, not the 90-minute no-history ceiling.
	await expect(page.getByText(/\d+ of 150 minutes/)).toBeVisible();
	// Calibrated history projects a known TSS budget; without it both values stay `--`.
	await expect(page.getByText(/Ride · powerTSS\s*[\d.]+\s*of\s*[\d.]+/).first()).toBeVisible();
	// Supported evidence permits hard sessions in the build phase.
	await expect(page.getByText('Ride · hard session, planned').first()).toBeVisible();
	await expect(page.getByText(/at most 5% above the prior four-week envelope/)).toBeVisible();
	await expect(page.getByText(/missing-evidence/)).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

/** The tier, periodization and priority selects must reach the planner, not just the markup. */
test('creates a plan with the selected volume tier, periodization and goal priority', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();

	await page.getByLabel('Goal name').fill('Priority fondo');
	await page.getByLabel('Start date (UTC)').fill('2026-12-14');
	await page.getByLabel('Goal date (UTC)').fill('2027-03-01');
	await nextStep(page, 2);
	await page.getByLabel('Monday', { exact: true }).fill('250');
	await page.getByLabel('Thursday', { exact: true }).fill('250');
	await nextStep(page, 3);
	// Priority sets the taper, so it sits with the other season-shape options.
	await page.getByLabel('Goal priority').selectOption('A');
	await page.getByLabel('Volume tier').selectOption('medium');
	await page.getByLabel('Periodization').selectOption('block');
	await page.getByLabel('Weekly training limit (minutes)').fill('500');
	await expect(page.getByText(/500 minutes available per week/)).toBeVisible();
	await expect(page.getByText(/below the medium tier/)).toHaveCount(0);

	const worker = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByRole('button', { name: 'Create plan' }).click();
	await worker;
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Priority fondo' })).toBeVisible();
	// The medium tier lets the cap follow the requested 500 minutes instead of the low-tier 360.
	await expect(
		page.getByText(
			'Weekly volume is capped at 500 minutes by requested volume, tier and availability.'
		)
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
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await expand(page, 'Ramp test');
	await page.getByText('Preview a cycling ramp test', { exact: true }).click();
	await page.getByLabel('Known FTP (W)').fill('250');
	await page.getByLabel('Maximum target (W)').fill('115');
	await page.getByRole('button', { name: 'Preview ramp steps' }).click();
	await expect(
		page.locator('details').filter({ hasText: 'Preview a cycling ramp test' }).getByRole('alert')
	).toContainText('does not allow a warm-up and an effort');
	await page.getByLabel('Maximum target (W)').fill('130');
	await page.getByRole('button', { name: 'Preview ramp steps' }).click();
	const steps = page.getByRole('list', { name: 'Ramp steps' });
	await expect(steps.getByRole('listitem')).toHaveText([
		'Warm-up: 5 min at 115 W',
		'Effort: 1 min at 130 W'
	]);
	await page.getByLabel('Test type').selectOption('ramp-lite');
	await expect(steps).toHaveCount(0);
	await page.getByRole('button', { name: 'Preview ramp steps' }).click();
	await expect(steps.getByRole('listitem')).toHaveText([
		'Warm-up: 5 min at 115 W',
		'Effort: 1 min at 123 W',
		'Effort: 1 min at 130 W'
	]);
	await page.reload();
	await expand(page, 'Ramp test');
	await page.getByText('Preview a cycling ramp test', { exact: true }).click();
	await expect(page.getByLabel('Known FTP (W)')).toHaveValue('');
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
	await page.getByText('Estimate FTP from this ride', { exact: true }).click();
	const effort = page.getByRole('combobox', { name: 'Test effort', exact: true });
	await expect(effort).toHaveValue('');
	await expect(page.getByText('Estimated FTP:', { exact: false })).toHaveCount(0);
	await effort.selectOption('twenty-minute');
	await page.getByRole('button', { name: 'Preview FTP estimate' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Estimated FTP:' })).toContainText(
		'228 W'
	);
	await effort.selectOption('eight-minute');
	await page.getByRole('button', { name: 'Preview FTP estimate' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'FTP estimate:' })).toContainText('--');
	const effortRating = page.getByRole('region', { name: 'How hard was this session?' });
	await expect(effortRating.getByText('Saved rating: --')).toBeVisible();
	await effortRating.getByRole('radio', { name: '7, Very hard' }).check();
	await effortRating.getByRole('button', { name: 'Save rating' }).click();
	await expect(effortRating.getByText('Rating saved.', { exact: false })).toBeVisible();
	await page.reload();
	await expect(effortRating.getByText('Saved rating: 7')).toBeVisible();
	await page.goto('/activity/simulated-effort');
	await expect(page.getByRole('heading', { name: /simulated/ })).toBeVisible();
	await expect(page.getByText('Estimate FTP from this ride', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'How hard was this session?' })).toHaveCount(0);
});

test('records the recommended session and shows completion with its review after reload', async ({
	page
}) => {
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedPlans(page);
	await page.reload();

	await page.getByRole('button', { name: 'Record planned session' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await expect(page.getByText('Planned session: 30 minutes (easy-30).')).toBeVisible();
	await expect(page.getByLabel('Sensor source')).toHaveCount(0);
	await page.getByRole('button', { name: 'Start session' }).click();
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	await expect(page.getByText('Ride · easy session, completed')).toBeVisible();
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
	await expect(page.getByRole('button', { name: 'Record planned session' })).toHaveCount(0);
	await page.reload();
	await showPlan(page);
	await expect(page.getByText('Ride · easy session, completed')).toBeVisible();
	await expect(page.getByText('Session reviewed', { exact: true })).toBeVisible();
	await expect(comparison).toBeVisible();
});

test('local evidence changes today’s guidance and a saved ride automatically rechecks the plan', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedPlans(page, false, true);
	await page.reload();
	await showPlan(page);

	const today = page.getByRole('region', { name: "Today's recommendation" });
	await expect(today.getByRole('heading', { name: 'No workout scheduled' })).toBeVisible();
	await expect(today.getByText('conservative-session', { exact: true })).toBeVisible();
	await expect(page.getByText('Ride · hard session, planned')).toBeVisible();

	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	await wellness
		.getByRole('group', { name: 'How sore are your muscles?' })
		.getByRole('radio', { name: '6 of 7' })
		.check();
	await wellness.getByRole('button', { name: 'Save check-in' }).click();
	await expect(wellness.getByRole('status')).toHaveText(
		'Check-in saved. Coach rechecked today’s session.'
	);
	await expect(today.getByRole('heading', { name: 'Ride · Planned easy session' })).toBeVisible();
	await expect(today.getByText('guardrail-soreness', { exact: true })).toBeVisible();
	await expect(today.getByText(/Reported soreness is at least 6/)).toBeVisible();

	await page.reload();
	await expect(today.getByRole('heading', { name: 'Ride · Planned easy session' })).toBeVisible();
	await expect(today.getByText('guardrail-soreness', { exact: true })).toBeVisible();
	await today.getByRole('button', { name: 'Record planned session' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start session' }).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.getByRole('status').filter({ hasText: /^Recording$/ })).toBeVisible();
	await expect(ride).toContainText(/Elapsed\s*0:00/);
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	// A timer wake-up must record a second before saving; no sensor readings are invented.
	await expect(ride).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);
	const recordingId = new URL(page.url()).pathname.split('/').at(-1)!;

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	const history = page.getByRole('region', { name: 'Decision and plan history' });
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
	await expect(page.getByText('Ride · easy session, completed')).toBeVisible();
	await expect(page.getByText('Ride · easy session, planned')).toBeVisible();
	await expect(page.getByText('Ride · easy session, missed')).toHaveCount(0);
	await expect(today.getByText('reconciled-session', { exact: true })).toBeVisible();
	await expect(today.getByRole('button', { name: 'Record planned session' })).toHaveCount(0);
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
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedPlans(page, false, false, 'library:z2_steady_68pct_45min');
	await page.reload();

	const today = page.getByRole('region', { name: "Today's recommendation" });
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
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
	await seedRidingHistory(page);
	await page.reload();

	await page.getByLabel('Goal name').fill('Adaptive fondo');
	await page.getByLabel('Start date (UTC)').fill('2026-12-12');
	await page.getByLabel('Goal date (UTC)').fill('2027-02-28');
	await nextStep(page, 2);
	await page.getByLabel('Saturday', { exact: true }).fill('120');
	await page.getByLabel('Monday', { exact: true }).fill('120');
	await page.getByLabel('Wednesday', { exact: true }).fill('120');
	await nextStep(page, 3);
	await page.getByLabel('Weekly training limit (minutes)').fill('360');
	await page.getByRole('button', { name: 'Create plan' }).click();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Adaptive fondo' })).toBeVisible();
	const firstFullWeek = page.getByRole('region', { name: 'Week 2026-12-19 to 2026-12-25' });
	const before = await firstFullWeek.getByText(/\d+ of \d+ minutes/).textContent();

	await seedExtraRides(page);
	await page.reload();
	const today = page.getByRole('region', { name: "Today's recommendation" });
	await today.getByRole('button', { name: 'Record planned session' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start session' }).click();
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.getByRole('status').filter({ hasText: /^Recording$/ })).toBeVisible();
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(ride).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	const notice = page.getByRole('status').filter({ hasText: 'Plan recalculated on' });
	await expect(notice).toContainText('2026-12-12');
	await expect(notice).toContainText(/\d+ changes? after today/);
	const history = page.getByRole('region', { name: 'Decision and plan history' });
	const recalculated = history
		.getByRole('listitem')
		.filter({ has: page.getByText('Plan recalculated', { exact: true }) });
	await expect(recalculated).toHaveCount(1);
	await expect(
		recalculated.getByRole('list', { name: 'Changes' }).getByText(/^Week of 2026-12-19: target/)
	).toBeVisible();
	await expect(recalculated).toContainText('replan-start:');
	await expect(firstFullWeek.getByText(/\d+ of \d+ minutes/)).not.toHaveText(before!);

	await page.reload();
	await showPlan(page);
	await expect(notice).toBeVisible();
	await expect(recalculated).toHaveCount(1);
	// Today's completed session is kept exactly; nothing is made up.
	await expect(page.getByText('Ride · easy session, completed')).toBeVisible();
});

test('creates a running plan from saved runs within the 30-day longest run', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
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

	await page.getByLabel('Goal name').fill('Spring half');
	await page.getByLabel('Start date (UTC)').fill('2026-12-14');
	await page.getByLabel('Goal date (UTC)').fill('2027-03-14');
	await nextStep(page, 2);
	for (const day of ['Tuesday', 'Saturday']) {
		await page.getByLabel(day, { exact: true }).fill(day === 'Saturday' ? '120' : '60');
		await page.getByLabel(`${day} sport`).selectOption('run');
	}
	await nextStep(page, 3);
	await page.getByLabel('Weekly training limit (minutes)').fill('240');
	await expect(
		page.getByText(
			'Your saved runs average 61 minutes per week over the last four weeks; longest in 30 days: 60 minutes.'
		)
	).toBeVisible();
	await expect(page.getByText(/Your saved rides/)).toHaveCount(0);
	await expect(page.getByLabel('Periodization')).toHaveValue('pyramidal');
	await expect(page.getByText(/Periodization is set to pyramidal for running/)).toBeVisible();
	await page.getByLabel('Periodization').selectOption('polarized');
	await page.getByRole('button', { name: 'Back' }).click();
	await page.getByLabel('Tuesday sport').selectOption('ride');
	await page.getByLabel('Tuesday sport').selectOption('run');
	await nextStep(page, 3);
	// An explicit choice is kept when the day sports change.
	await expect(page.getByLabel('Periodization')).toHaveValue('polarized');
	await expect(page.getByText(/Periodization is set to pyramidal/)).toHaveCount(0);
	await page.getByLabel('Periodization').selectOption('pyramidal');

	await page.getByRole('button', { name: 'Create plan' }).click();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Spring half' })).toBeVisible();
	await expect(page.getByText('Run · easy session, planned').first()).toBeVisible();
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
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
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

	await page.getByLabel('Goal name').fill('Run loop');
	await page.getByLabel('Start date (UTC)').fill('2026-12-12');
	await page.getByLabel('Goal date (UTC)').fill('2027-03-14');
	await nextStep(page, 2);
	for (const day of ['Saturday', 'Tuesday', 'Thursday']) {
		await page.getByLabel(day, { exact: true }).fill('60');
		await page.getByLabel(`${day} sport`).selectOption('run');
	}
	await nextStep(page, 3);
	await page.getByLabel('Weekly training limit (minutes)').fill('240');
	await page.getByRole('button', { name: 'Create plan' }).click();
	await showPlan(page);
	await expect(page.getByRole('heading', { name: 'Run loop' })).toBeVisible();

	// Fresh, longer runs change the measured volume the later weeks are built on.
	await seedRuns(page, [
		['loop-extra-8', Date.UTC(2026, 11, 8, 7), 60],
		['loop-extra-11', Date.UTC(2026, 11, 11, 7), 60]
	]);
	await page.reload();
	const today = page.getByRole('region', { name: "Today's recommendation" });
	await today.getByRole('button', { name: 'Record planned session' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await page.getByRole('button', { name: 'Start session' }).click();
	const live = page.getByRole('region', { name: /^Live / });
	await expect(live.getByRole('status').filter({ hasText: /^Recording$/ })).toBeVisible();
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:02Z'));
	await expect(live).toContainText(/Elapsed\s*(?!0:00)\d+:\d{2}/);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page).toHaveURL(/\/activity\/[^/?]+$/);

	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await showPlan(page);
	// The saved run is matched to today's planned run by sport, then the plan is recalculated.
	await expect(page.getByText('Run · easy session, completed')).toBeVisible();
	await expect(page.getByRole('status').filter({ hasText: 'Plan recalculated on' })).toBeVisible();
	await expect(page.getByText(/Ride · /)).toHaveCount(0);
});

test('Coach shows fatigue from every sport and links to it on Athlete', async ({ page }) => {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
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
	await expect(summary).toContainText('Estimated from Ride and Run load (powerTSS and rTSS) up to');
	// 100 on the 10th and 50 on the 11th: fatigue 100/7 + (50 - 100/7)/7, so the ride counts.
	const tiles = summary.getByRole('definition');
	await expect(tiles.nth(1)).toHaveText('19');
	await expect(summary).toContainText(/Your form is building fitness \(TSB -16\)/);
	await summary.getByRole('link', { name: 'See how they changed on Athlete' }).click();
	await expect(page).toHaveURL(/\/athlete$/);
	await expect(
		page.getByRole('region', { name: 'Fitness, fatigue and form', exact: true })
	).toContainText('Ride and Run load (powerTSS and rTSS), added up, to');
});

/**
 * The create form draws the season its options would generate, from the planner in its
 * worker, updates it as the options change and saves nothing until Create plan.
 */
test('previews the season live from the plan options without saving a plan', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/coach');
	await page.getByLabel('Goal name').fill('Preview fondo');
	await page.getByLabel('Start date (UTC)').fill('2026-12-14');
	await page.getByLabel('Goal date (UTC)').fill('2027-03-01');
	await nextStep(page, 2);
	const season = page.getByRole('region', { name: 'Your season at a glance' });
	const planned = page.waitForEvent('worker', (item) =>
		item.url().includes('season-planner.worker')
	);
	await page.getByLabel('Tuesday', { exact: true }).fill('60');
	await page.getByLabel('Saturday', { exact: true }).fill('120');
	// The preview runs the real planner off the main thread, as generation does.
	await planned;
	await expect(season).toContainText('11 weeks to Preview fondo');
	await expect(season).toContainText('7-day taper');
	await nextStep(page, 3);
	await page.getByLabel('Goal priority').selectOption('A');
	await expect(season).toContainText('14-day taper');
	// Without saved history the planner starts conservatively, and the preview says so.
	await expect(
		season.getByRole('listitem').filter({ hasText: /starting ceiling of 90/ })
	).toBeVisible();
	await expect(season.getByText('low', { exact: true })).toBeVisible();

	await season.getByRole('slider').fill('3');
	await expect(season.getByText(/Week 3 · \d/)).toBeVisible();
	await season.getByText('Show the weeks as a table').click();
	await expect(season.getByRole('table').getByRole('row')).toHaveCount(12);
	await season.getByRole('button', { name: 'Scheduled (min)' }).click();
	await expect(season.getByRole('columnheader', { name: 'Scheduled (min)' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	// A preview is never a plan: reloading still offers the create form.
	await page.reload();
	await expect(
		page.getByRole('heading', { name: 'Create your plan in three steps' })
	).toBeVisible();
});
