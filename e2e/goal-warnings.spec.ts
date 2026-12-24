// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Read the seeded plan and the audit log straight from IndexedDB. */
async function readState(page: Page) {
	return page.evaluate(async () => {
		const request = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const read = <T>(request: IDBRequest<T>) =>
			new Promise<T>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readonly');
		const plan = await read(tx.objectStore('coaching.plan').get('goal-plan'));
		const audit = await read(tx.objectStore('coaching.audit').getAll());
		db.close();
		return { plan, audit };
	});
}

test('goal guardrails warn without changing the plan and recheck from the keyboard', async ({
	page
}) => {
	// Longer than the default: the flow reloads, seeds IndexedDB, walks two sheets and
	// polls the audit log, so a slow CI runner exceeds the 30 s default near the last steps.
	test.setTimeout(120000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 21, 12);
	});
	await page.goto('/coach');
	await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();

	const before = await page.evaluate(async () => {
		const request = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction(
			['coaching.plan', 'coaching.audit', 'analysis.wellness'],
			'readwrite'
		);
		const now = Date.now();
		const today = new Date(now).toISOString().slice(0, 10);
		const endDate = new Date(now + 6 * 86_400_000).toISOString().slice(0, 10);
		const plan = {
			id: 'goal-plan',
			goal: { id: 'goal', name: 'Goal fondo', date: '2027-03-01', priority: 'B' },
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
					endDate,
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
		tx.objectStore('analysis.wellness').put({
			id: today,
			at: now,
			sleep: 5,
			fatigue: 5,
			stress: 5,
			soreness: 6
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

	// The visit itself evaluates the guardrails, once per plan, revision and day.
	await expect
		.poll(async () => (await readState(page)).audit.some((entry) => entry.kind === 'goal-warnings'))
		.toBe(true);

	// The warnings moved from an on-page region into "Your plan" › "Checks".
	await page.getByRole('button', { name: 'Your plan' }).click();
	// A goal-directed plan has no "Missed sessions" row; "Recording coverage" is a row now.
	await expect(page.getByText('Missed sessions', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Recording coverage' })).toBeVisible();
	await page.getByRole('button', { name: 'Checks', exact: true }).click();

	const banner = page.getByRole('region', { name: 'Guardrail warnings' });
	await expect(banner).toBeVisible();

	// The warning list is collapsible; expand it before asserting its contents.
	await expect(banner.locator('summary')).toBeVisible();
	await banner.locator('summary').click();
	await expect(banner.getByText('Warning', { exact: true }).first()).toBeVisible();
	await expect(banner.getByText('Data unavailable', { exact: true }).first()).toBeVisible();
	await expect(banner.getByText(/Soreness 6/)).toBeVisible();
	await expect(banner.getByText(/Hooper load 21/)).toBeVisible();
	await expect(banner.getByText(/plan revision 1 unchanged/)).toBeVisible();
	await expect(banner.getByText(/not a safety approval|never change your sessions/)).toBeVisible();

	const initial = await readState(page);
	expect(initial.plan).toEqual(before);
	expect(initial.audit.some((entry) => entry.kind === 'goal-warnings')).toBe(true);
	expect(initial.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);

	// A keyboard recheck appends a fresh audit and still changes nothing.
	const recheck = banner.getByRole('button', { name: 'Recheck warnings' });
	await expect(recheck).toBeEnabled();
	expect((await recheck.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	const counted = initial.audit.filter((entry) => entry.kind === 'goal-warnings').length;
	await recheck.focus();
	await page.keyboard.press('Enter');
	await expect
		.poll(
			async () =>
				(await readState(page)).audit.filter((entry) => entry.kind === 'goal-warnings').length
		)
		.toBeGreaterThan(counted);
	const after = await readState(page);
	expect(after.plan).toEqual(before);
	expect(after.plan.revision).toBe(1);
	expect(after.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);

	// Close both sheets and check in again from the week under the bike. The seed has no goal
	// requirements, so the app reports that it cannot recalculate the weeks: read and dismiss.
	await page.keyboard.press('Escape');
	await expect(banner).toBeHidden();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Dismiss' }).click();
	await page.getByRole('button', { name: /^Week 1, this week/ }).click();
	await page.getByRole('button', { name: 'How do you feel?' }).click();
	const soreness = page.getByRole('group', { name: 'How sore are your muscles?' });
	await soreness.getByRole('radio', { name: '1 of 7, Not at all' }).check();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(soreness).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);

	// The new answers replace the old warnings without a recheck.
	await page.getByRole('button', { name: 'Your plan' }).click();
	await page.getByRole('button', { name: 'Checks', exact: true }).click();
	await expect(banner.locator('summary')).toBeVisible();
	await banner.locator('summary').click();
	await expect(banner.getByText(/Soreness 6/)).toHaveCount(0);

	const saved = await readState(page);
	expect(saved.plan).toEqual(before);
	expect(saved.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);
});
