// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('goal guardrails warn without changing the plan and recheck from the keyboard', async ({
	page
}) => {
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
	const banner = page.getByRole('region', { name: 'Guardrail warnings' });
	await expect(banner).toBeVisible();
	// The warning list is collapsible; expand it before asserting its contents.
	await banner.locator('summary').click();
	await expect(banner.getByText('Warning', { exact: true }).first()).toBeVisible();
	await expect(banner.getByText('Data unavailable', { exact: true }).first()).toBeVisible();
	await expect(banner.getByText(/Soreness 6/)).toBeVisible();
	await expect(banner.getByText(/Hooper load 21/)).toBeVisible();
	await expect(banner.getByText(/plan revision 1 unchanged/)).toBeVisible();
	await expect(banner.getByText(/not a safety approval|never change your sessions/)).toBeVisible();
	await expect(page.getByText('Missed sessions', { exact: true })).toHaveCount(0);
	await expect(page.getByText('Recording coverage', { exact: true })).toBeVisible();

	const readState = () =>
		page.evaluate(async () => {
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
	const initial = await readState();
	expect(initial.plan).toEqual(before);
	expect(initial.audit.some((entry) => entry.kind === 'goal-warnings')).toBe(true);
	expect(initial.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);

	const recheck = banner.getByRole('button', { name: 'Recheck warnings' });
	await expect(recheck).toBeEnabled();
	const box = await recheck.boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	await recheck.focus();
	await page.keyboard.press('Enter');
	await page.waitForFunction(
		async (count) => {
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
			const tx = db.transaction('coaching.audit', 'readonly');
			const audit = await read(tx.objectStore('coaching.audit').getAll());
			db.close();
			return audit.filter((entry) => entry.kind === 'goal-warnings').length > count;
		},
		initial.audit.filter((entry) => entry.kind === 'goal-warnings').length
	);
	const after = await readState();
	expect(after.plan).toEqual(before);
	expect(after.plan.revision).toBe(1);
	expect(after.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);

	const wellness = page.getByRole('region', { name: 'How do you feel today?' });
	const soreness = wellness.getByRole('group', { name: 'How sore are your muscles?' });
	await soreness.getByRole('radio', { name: '1 of 7, Not at all' }).check();
	await wellness.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(wellness.getByText('Saved.', { exact: true })).toBeVisible();
	await expect(banner.getByText(/Soreness 6/)).toHaveCount(0);
	await expect(banner.getByText(/Hooper load 21/)).toHaveCount(0);
	const saved = await readState();
	expect(saved.plan).toEqual(before);
	expect(saved.audit.some((entry) => entry.kind === 'plan-adapted')).toBe(false);
});
