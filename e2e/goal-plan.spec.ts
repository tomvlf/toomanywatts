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

test('creates a goal-directed plan from the goal form', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 21, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	// Choose goal-based coaching explicitly.
	await page.getByRole('radio', { name: /Goal-based coaching/ }).check();

	// Fill the goal form: name and template (the form pre-selects the first
	// approved template); weekdays default to Tue/Thu/Sat.
	await page.getByLabel('Goal name').fill('Gran Fondo Sportive');
	const template = page.getByLabel('Goal template');
	await expect(template).not.toHaveValue('');

	// Preview the assessment before creating.
	await page.getByRole('button', { name: 'Preview assessment' }).click();
	const create = page.getByRole('button', { name: 'Create goal plan' });
	await expect(create).toBeEnabled();

	await create.click();

	// The plan is saved as goal-directed with a template and a generated audit.
	await expect
		.poll(async () => (await readState(page)).plans.length)
		.toBe(1);
	const { plans, audit } = await readState(page);
	const plan = plans[0];
	expect(plan.planningMode).toBe('goal-directed');
	expect(plan.goalTemplateId).toBeTruthy();
	expect(plan.goal.name).toBe('Gran Fondo Sportive');
	expect(plan.goalDays.length).toBeGreaterThan(0);
	expect(audit.some((entry: { kind: string }) => entry.kind === 'plan-generated')).toBe(true);

	// The coach page now shows the saved goal plan, not the creation form.
	await expect(page.getByRole('heading', { name: 'New plan' })).toHaveCount(0);
});

test('rechecks a goal-directed plan through the wellness trigger without legacy writes', async ({
	page
}) => {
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
			goalRequirements: { sport: 'ride', targetElevationM: null, surface: 'road', terrain: 'rolling' },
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

	// Saving a wellness check-in rechecks the latest plan. For a goal-directed
	// plan the recheck dispatches to goal adaptation then goal warnings; it must
	// never write a legacy adaptation audit shape or skip the goal path.
	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	const soreness = wellness.getByRole('group', { name: 'How sore are your muscles?' });
	await soreness.getByRole('radio', { name: '1 of 7, Not at all' }).check();
	await wellness.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(wellness.getByText('Saved.', { exact: true })).toBeVisible();

	// The recheck evaluated goal warnings (a standalone audit, no plan write from
	// the warning itself) and left the plan intact or adapted it cleanly.
	await expect
		.poll(async () => (await readState(page)).audit.some((e: { kind: string }) => e.kind === 'goal-warnings'))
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
