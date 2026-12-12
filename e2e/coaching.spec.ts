import { expect, test, type Page } from '@playwright/test';

/** Seed one past planned session plus today's session to exercise explicit confirmation. */
async function seedPlans(page: Page) {
	await page.evaluate(async () => {
		const openRequest = indexedDB.open('tmw');
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			openRequest.onsuccess = () => resolve(openRequest.result);
			openRequest.onerror = () => reject(openRequest.error);
		});
		const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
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
									workoutId: 'easy-30',
									minutes: 30,
									intensity: 'easy',
									estimatedTss: null,
									appliedRules: []
								}
							],
							appliedRules: []
						}
					]
				: [],
			workoutIds: withSession ? ['easy-30'] : [],
			appliedRules: []
		});
		const older = makePlan('older', now - 1000, false);
		const latest = makePlan('latest', now, true);
		plans.put(older);
		plans.put(latest);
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
	});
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
	await expect(page.getByRole('heading', { name: 'No saved plan yet' })).toBeVisible();

	await seedPlans(page);
	await page.reload();

	await expect(page.getByRole('heading', { name: "Today's recommendation" })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'latest fondo' })).toBeVisible();
	await expect(
		page.getByText("Today's recommendation is the planned easy workout easy-30 (30 minutes).", {
			exact: true
		})
	).toBeVisible();
	await expect(
		page.getByRole('region', { name: "Today's recommendation" }).getByText('missing-or-limited-evidence', {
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
		page.getByRole('status').getByText(
			'Plan adapted. See the decision and plan history for the reasons.'
		)
	).toBeVisible();
	await expect(page.getByText('Ride · easy session, missed')).toBeVisible();
	await expect(page.getByText(/missed-session-no-make-up/)).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
