// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

test.skip(!process.env.TMW_PERFORMANCE, 'Run with npm run test:e2e:performance');

const GOALS = [
	['gran fondo', /^Gran fondo/],
	['marathon', /^Marathon/],
	['1,500 m', /^1,500 m swim/],
	['3 km', /^3 km swim/],
	['5 km', /^5 km swim/],
	['2,000 m row', /^2,000 m row/],
	['head race', /^Head race/],
	['row half marathon', /^Row half marathon/]
] as const;

/** Creates a plan and measures its smooth road movement after one arrow key. */
async function createAndMeasure(page: Page, goal: RegExp) {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 22, 12);
		const tasks: { startTime: number; duration: number }[] = [];
		const ride = { started: Number.POSITIVE_INFINITY, changes: 0, first: '', last: '' };
		Object.assign(window, { __roadTasks: tasks, __roadRide: ride });
		new PerformanceObserver((list) => {
			tasks.push(
				...list.getEntries().map((entry) => ({
					startTime: entry.startTime,
					duration: entry.duration
				}))
			);
		}).observe({ type: 'longtask', buffered: true });
		new MutationObserver(() => {
			// The picture says at which place on the road it was drawn.
			const at = document.querySelector<HTMLElement>('.pull canvas')?.dataset.at ?? '';
			if (Number.isFinite(ride.started) && at && at !== ride.last) {
				if (!ride.first) ride.first = at;
				ride.last = at;
				ride.changes += 1;
			}
		}).observe(document, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-at']
		});
	});
	await page.goto('/coach');
	await page.getByRole('button', { name: goal }).click();
	await page.getByRole('button', { name: /18 March 2027/ }).click();
	await page.getByRole('button', { name: 'Create plan' }).click();
	await expect(page.getByRole('region', { name: 'Today' })).toBeVisible({ timeout: 30_000 });
	await page.waitForTimeout(2500);
	await page.locator('.pull').focus();
	await page.evaluate(() => {
		const state = window as unknown as {
			__roadTasks: { startTime: number; duration: number }[];
			__roadRide: { started: number; changes: number; first: string; last: string };
		};
		state.__roadTasks.length = 0;
		state.__roadRide.started = performance.now();
		state.__roadRide.changes = 0;
		state.__roadRide.first = '';
		state.__roadRide.last = '';
	});
	await page.keyboard.press('ArrowUp');
	await page.waitForTimeout(1500);
	return page.evaluate(() => {
		const state = window as unknown as {
			__roadTasks: { startTime: number; duration: number }[];
			__roadRide: { started: number; changes: number; first: string; last: string };
		};
		return {
			tasks: state.__roadTasks.filter((entry) => entry.startTime >= state.__roadRide.started),
			ride: state.__roadRide
		};
	});
}

for (const [name, goal] of GOALS)
	test(`${name}: the moving road has no task over 50 ms at six times slowdown`, async ({
		page
	}, testInfo) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 390, height: 844 });
		expect(
			await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('longtask'))
		).toBe(true);
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
		const { tasks, ride } = await createAndMeasure(page, goal);
		expect(Number.isFinite(ride.started)).toBe(true);
		expect(ride.changes).toBeGreaterThan(2);
		expect(ride.last).not.toBe(ride.first);
		await testInfo.attach('six-times-slowdown', {
			body: JSON.stringify({ goal: name, movingRoad: ride, tasks }, null, 2),
			contentType: 'application/json'
		});
		expect(Math.max(0, ...tasks.map((entry) => entry.duration))).toBeLessThanOrEqual(50);
	});
