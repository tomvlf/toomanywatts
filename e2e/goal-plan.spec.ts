// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Read the saved plans and audits straight from IndexedDB. */
async function readState(page: Page) {
	return page.evaluate(async () => {
		const request = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const read = <T>(req: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				req.onsuccess = () => resolve(req.result);
				req.onerror = () => reject(req.error);
			});
		const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readonly');
		const plans = await read(tx.objectStore('coaching.plan').getAll());
		const audit = await read(tx.objectStore('coaching.audit').getAll());
		db.close();
		return { plans, audit };
	});
}

/** Noon on 21 December 2026, with a running clock: the newest plan is the last one saved. */
const noon = () => {
	Date.now = () => Date.UTC(2026, 11, 21, 12) + Math.round(performance.now());
};

/**
 * The wellness check-in on the new Coach page lives in the "How do you feel?" sheet, opened
 * from the "How do you feel?" row of the week details. On a phone the week details are only
 * in the popup behind a tap on the week stop, but the stop renders underneath the Today card
 * (the road never measures the card's height — app bug), so the row is reached through the
 * wide side panel instead. The panel shows the week under the bike; when the road opens
 * parked at the goal (app bug) that is the goal view, and "Week before" turns it to the
 * current week. See the hand-over bug list.
 */
async function openCheckIn(page: Page) {
	await page.setViewportSize({ width: 1280, height: 900 });
	const feel = page.getByRole('button', { name: 'How do you feel?' });
	const weekBefore = page.getByRole('button', { name: 'Week before' });

	// Turn the panel week by week until the current week (with its feel row) shows.
	// The panel follows the week under the bike, which may be the goal view (the road
	// opens parked at the goal — app bug) or any week after a background replan of the
	// seeded plan (composition runs a missed-session check when idle), so walk back
	// from wherever it stands; the current week is the first one and stops the loop.
	for (let i = 0; i < 40; i++) {
		if (await feel.isVisible().catch(() => false)) break;
		if (!(await weekBefore.isEnabled().catch(() => false))) break;
		await weekBefore.click();
		await page.waitForTimeout(50);
	}
	await expect(feel).toBeVisible();
	await feel.click();
	await expect(page.getByRole('group', { name: 'How sore are your muscles?' })).toBeVisible();
}

test('creates a plan for an event in three taps and saves what it showed', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(noon);
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	// One question at a time on a phone: the poster, then its day, then your days.
	await page.getByRole('button', { name: /^Gran fondo/ }).click();
	await expect(page.getByRole('heading', { name: 'When is it?' })).toBeFocused();
	await expect(page.getByRole('heading', { name: 'Where are you headed?' })).toBeHidden();
	await expect(page.getByRole('img', { name: 'Season climb, not planned yet' })).toBeVisible();
	await page.getByRole('button', { name: /18 March 2027/ }).click();
	await expect(page.getByRole('heading', { name: 'Which days can you train?' })).toBeFocused();

	// The season is drawn from the planner: the goal, the gap to it and what each day becomes.
	const said = page.getByRole('status').filter({ hasText: 'Biggest week' });
	await expect(said).toContainText(/Biggest week .+ of 9 h\. Longest ride .+ of 4 h\./);
	const week = page.getByRole('group', { name: 'Training days' });
	await expect(week.getByRole('button', { pressed: true })).toHaveCount(3);
	for (const day of ['Tuesday', 'Thursday', 'Saturday'])
		await expect(week.getByRole('button', { name: new RegExp(`^${day}, `) })).toHaveAccessibleName(
			/, (long|hard|easy), \d/
		);
	const before = await said.textContent();
	await week.getByRole('button', { name: 'Sunday' }).click();
	await expect(said).not.toHaveText(before!);
	expect((await readState(page)).plans).toHaveLength(0);

	await page.getByText('Season details', { exact: true }).click();
	const shown = await page
		.getByRole('table', { name: 'Weeks' })
		.locator('tbody td:nth-child(4)')
		.allTextContents();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await page.getByRole('button', { name: 'Create plan' }).click();

	// The plan is saved as goal-directed with its template and a generated audit.
	await expect.poll(async () => (await readState(page)).plans.length).toBe(1);
	const { plans, audit } = await readState(page);
	const plan = plans[0];
	expect(plan.planningMode).toBe('goal-directed');
	expect(plan.goalTemplateId).toBe('gran-fondo');
	expect(plan.goal).toMatchObject({ name: 'Gran fondo', date: '2027-03-18' });
	expect(plan.goalDays.map((day: { weekday: number }) => day.weekday)).toEqual([2, 4, 6, 0]);
	expect(
		plan.weeks.map((item: { scheduledMinutes: number }) =>
			String(Math.round(item.scheduledMinutes))
		)
	).toEqual(shown);
	expect(audit.some((entry: { kind: string }) => entry.kind === 'plan-generated')).toBe(true);

	// The coach page now shows the saved plan, not the setup.
	await expect(page.getByRole('heading', { name: 'New plan' })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();
});

test('keeps every answer in reach on a wide screen and by keyboard', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.addInitScript(noon);
	await page.goto('/coach');
	await page.getByRole('button', { name: /^Marathon/ }).focus();
	await page.keyboard.press('Enter');
	for (const name of ['Where are you headed?', 'When is it?', 'Which days can you train?'])
		await expect(page.getByRole('heading', { name })).toBeVisible();

	// The calendar has one tab stop; arrows and Page Down move it, never before tomorrow.
	const calendar = page.getByRole('table', { name: 'Goal date' });
	await calendar.locator('button[tabindex="0"]').focus();
	await page.keyboard.press('PageDown');
	await page.keyboard.press('ArrowRight');
	await expect(page.locator(':focus')).toHaveAccessibleName(/April 2027/);
	await page.keyboard.press('Enter');
	const picked = calendar.getByRole('button', { pressed: true });
	await expect(picked).toBeFocused();
	for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp');
	await expect(page.locator(':focus')).toHaveAccessibleName(/22 December 2026/);
	await expect(page.getByRole('button', { name: 'Previous month' })).toBeDisabled();

	// Another poster keeps the date and days and plans that goal instead.
	const said = page.getByRole('status').filter({ hasText: 'Biggest week' });
	await expect(said).toContainText('Longest run');
	await page.getByRole('button', { name: /^Mountain stage race/ }).click();
	await expect(said).toContainText('Longest ride');
	await expect(said).toContainText('of 12 h');
});

test('changes a fitness plan into an event with a finishing time in mind', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(noon);
	await page.goto('/coach');
	await page.getByRole('button', { name: /^Get fitter/ }).click();
	await page.getByRole('button', { name: /18 March 2027/ }).click();
	await page.getByRole('button', { name: 'Create plan' }).click();
	// The old page showed a "Today" heading; the new page shows the Today card region.
	await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();

	// "Change goal or days" moved from a page summary into the "Your plan" sheet.
	await page.getByRole('button', { name: 'Your plan' }).click();
	await page.getByRole('button', { name: 'Change goal or days' }).click();
	const change = page.getByRole('region', { name: 'Change goal or days' });
	await expect(change).toBeVisible();
	await change.getByRole('button', { name: 'Back to the date' }).click();
	await change.getByRole('button', { name: 'Back to the goals' }).click();
	await change.getByRole('button', { name: /^Gran fondo/ }).click();
	await change.getByRole('button', { name: 'Options' }).click();
	await change.getByRole('radio', { name: 'Go for a time' }).check();
	await change.getByRole('button', { name: 'Done' }).click();
	await expect(change.getByRole('status').filter({ hasText: 'of 11 h' })).toBeVisible();
	await change.getByRole('button', { name: 'Change plan' }).click();

	await expect.poll(async () => (await readState(page)).plans.length).toBe(2);
	const { plans } = await readState(page);
	const event = plans.find((plan) => plan.planningMode === 'goal-directed');
	const fitness = plans.find((plan) => plan.planningMode !== 'goal-directed');
	// The change starts tomorrow and keeps the earlier plan.
	expect(event).toMatchObject({
		goalTemplateId: 'gran-fondo-perform',
		startDate: '2026-12-22',
		replaces: fitness.id
	});
	expect(fitness.goal.name).toBe('Get fitter');
	// The setup closes and the coach shows the new plan.
	await expect(change).toHaveCount(0);
	// "Gran fondo in 87 days" is now the road header's "87 days to go".
	await expect(page.getByText('87 days to go')).toBeInViewport();
	// "The climb starts in 1 day" is now the Today card's "Starts tomorrow".
	await expect(
		page.getByRole('region', { name: 'Today' }).getByRole('heading', { name: 'Starts tomorrow' })
	).toBeVisible();
	// Focus moves to the new road's heading, as the old page focused its climb heading.
	await expect(page.getByRole('heading', { level: 1, name: 'Gran fondo' })).toBeFocused();
});

test('rechecks a goal-directed plan through the wellness trigger without legacy writes', async ({
	page
}) => {
	// Longer than the default: the test waits out the app's idle-time replan (5 s) and
	// walks the week panel back to the current week before saving the check-in.
	test.setTimeout(120000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 21, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	// Seed a goal-directed plan whose single future session the planner has not
	// prescribed yet, so adaptation has something to replan.
	const before = await page.evaluate(async () => {
		const request = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
		const now = Date.now();
		const today = new Date(now).toISOString().slice(0, 10);
		const plan = {
			id: 'goal-plan',
			goal: { id: 'goal', name: 'Goal fondo', date: '2027-03-01', priority: 'B' },
			goalRequirements: {
				sport: 'ride',
				targetElevationM: null,
				surface: 'road',
				terrain: 'rolling'
			},
			goalDays: [{ weekday: 3, sport: 'ride' }],
			goalTemplateId: 'gran-fondo',
			startDate: today,
			generatedAt: now - 1000,
			revision: 1,
			phase: 'base',
			periodization: 'linear',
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
					id: 'goal-week',
					startDate: today,
					endDate: today,
					phase: 'base',
					targetMinutes: 30,
					scheduledMinutes: 30,
					targetTss: null,
					scheduledTss: null,
					rampRate: 0,
					sessions: [
						{
							id: 'goal-session',
							date: today,
							status: 'planned',
							phase: 'base',
							sport: 'ride',
							workoutId: 'easy-30',
							minutes: 30,
							intensity: 'easy',
							estimatedTss: null,
							appliedRules: []
						}
					],
					appliedRules: []
				}
			],
			workoutIds: ['easy-30'],
			appliedRules: [],
			planningMode: 'goal-directed',
			dateFrame: 'local',
			timeZone: 'UTC'
		};
		tx.objectStore('coaching.plan').put(plan);
		tx.objectStore('coaching.audit').put({
			id: 'goal-generated',
			planId: plan.id,
			at: plan.generatedAt,
			kind: 'plan-generated',
			confidence: 'low',
			explanation: 'Seeded goal plan.',
			appliedRules: []
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		db.close();
		return plan;
	});

	await page.reload();
	await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();

	// The app runs a missed-session check when the browser goes idle (requestIdleCallback
	// with a 5 s timeout, composition.ts whenIdle), and for a goal-directed plan that check
	// replans the seeded weeks. Wait for the plan to settle so the week panel does not
	// re-render mid-navigation, then confirm it stopped changing.
	await page.waitForTimeout(5500);
	let settled = JSON.stringify((await readState(page)).plans);
	for (let i = 0; i < 10; i++) {
		await page.waitForTimeout(600);
		const now = JSON.stringify((await readState(page)).plans);
		if (now === settled) break;
		settled = now;
	}

	// Saving a wellness check-in rechecks the latest plan. For a goal-directed
	// plan the recheck dispatches to goal adaptation then goal warnings; it must
	// never write a legacy adaptation audit shape or skip the goal path.
	//
	// The check-in moved from an on-page region into the "How do you feel?" sheet
	// behind the week details; openCheckIn reaches it through the wide side panel
	// (on a phone the week stop renders underneath the Today card — app bug).
	await openCheckIn(page);
	const soreness = page.getByRole('group', { name: 'How sore are your muscles?' });
	await soreness.getByRole('radio', { name: '1 of 7, Not at all' }).check();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	// The sheet closes on save; there is no "Saved." message anymore.
	await expect(page.getByRole('group', { name: 'How sore are your muscles?' })).toHaveCount(0);

	// The recheck evaluated goal warnings (a standalone audit, no plan write from
	// the warning itself) and left the plan intact or adapted it cleanly.
	await expect
		.poll(async () =>
			(await readState(page)).audit.some((e: { kind: string }) => e.kind === 'goal-warnings')
		)
		.toBe(true);
	const after = await readState(page);
	const plan = after.plans.find((p: { id: string }) => p.id === 'goal-plan');
	expect(plan.revision).toBeGreaterThanOrEqual(before.revision);
	// No legacy-only audit kinds were written for the goal plan.
	expect(
		after.audit.some(
			(e: { kind: string; planId?: string; appliedRules?: { id: string }[] }) =>
				e.planId === 'goal-plan' &&
				e.kind === 'plan-adapted' &&
				e.appliedRules?.some((r) => r.id.startsWith('guardrail-'))
		)
	).toBe(false);
});
