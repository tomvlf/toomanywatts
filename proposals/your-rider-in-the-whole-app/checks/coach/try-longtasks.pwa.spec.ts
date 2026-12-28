// SPDX-License-Identifier: Apache-2.0
// Probe for the plan's step 4 check: with the processor slowed 6x, no main-thread task over 50 ms
// while the Coach road moves. Run from the trial worktree, against the dev server:
//   node scripts/one-at-a-time.mjs npx playwright test e2e/try-longtasks.spec.ts
// or against the production build (after npm run build), with the pwa config and this file copied
// to e2e-pwa/ with the fixture import adjusted to '../e2e/fixtures/coach-season'.
import { expect, test } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from '../e2e/fixtures/coach-season';

test.use({ timezoneId: 'UTC' });

test('no task over 50 ms while the road moves, at 6x slower CPU', async ({ page }, testInfo) => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await installCoachClock(page, '2027-02-04');
	// Collect long tasks (over 50 ms by definition) from the first navigation on. The `type` form
	// of observe() is the one this Chromium honours; `entryType` sees nothing. Tasks driven through
	// Runtime.evaluate are not reported; real page tasks — scripts, input handlers, animation
	// frames — are.
	await page.addInitScript(() => {
		(window as unknown as { __lt: { d: number; t: number }[] }).__lt = [];
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries())
				(window as unknown as { __lt: { d: number; t: number }[] }).__lt.push({
					d: entry.duration,
					t: entry.startTime
				});
		}).observe({ type: 'longtask', buffered: true } as PerformanceObserverInit);
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
	await seedCoachSeason(page);
	await expect(page.locator('.rider svg')).toBeVisible({ timeout: 90_000 });
	await page.waitForTimeout(2500);
	const read = async (label: string) => {
		const lt = (await page.evaluate(() => (window as unknown as { __lt: { d: number }[] }).__lt)) ?? [];
		const worst = lt.reduce((m, e) => Math.max(m, e.d), 0);
		console.log(
			`${label}: ${lt.length} long tasks, worst ${worst.toFixed(1)} ms [${lt.map((e) => Math.round(e.d)).join(', ')}]`
		);
		await page.evaluate(() => {
			(window as unknown as { __lt: unknown[] }).__lt = [];
		});
		return { label, lt, worst };
	};
	const phases = [] as { label: string; lt: { d: number }[]; worst: number }[];
	phases.push(await read('load'));
	const pull = page.getByRole('group', { name: /Your season as a road/ });
	await pull.focus();
	for (let i = 0; i < 8; i++) {
		await page.keyboard.press('ArrowUp');
		await page.waitForTimeout(400);
	}
	phases.push(await read('moving (8x ArrowUp)'));
	// Another size makes a new drawing; building it is its own phase.
	await page.setViewportSize({ width: 412, height: 800 });
	await page.waitForTimeout(1200);
	phases.push(await read('new size (new drawing)'));
	for (let i = 0; i < 4; i++) {
		await page.keyboard.press('ArrowDown');
		await page.waitForTimeout(400);
	}
	phases.push(await read('moving after new size (4x ArrowDown)'));
	// Proof the observer works on this page in this session: deliberate busy animation frames must
	// be seen. An inline script element would be stopped by the CSP, so the proof uses frames.
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				let left = 2;
				const step = () => {
					const t = performance.now();
					while (performance.now() - t < 400) {
						// Deliberately busy.
					}
					if (--left <= 0) resolve();
					else requestAnimationFrame(step);
				};
				requestAnimationFrame(step);
			})
	);
	await page.waitForTimeout(400);
	const proof = await read('observer sensitivity proof (must be >= 250)');
	await testInfo.attach('longtasks', { body: JSON.stringify({ phases, proof }, null, 2), contentType: 'application/json' });
	expect(proof.worst).toBeGreaterThanOrEqual(250);
	// The limit is for moving the road; building a new drawing on a new size is reported apart.
	for (const phase of phases.filter((p) => p.label.startsWith('moving')))
		expect(phase.worst, phase.label).toBeLessThanOrEqual(50);
});
