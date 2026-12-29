// Copy to e2e/zz-week-rounding.spec.ts, run with npm run test:e2e, then delete the copy.
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';

test.use({ timezoneId: 'UTC' });

test('measures actual week scroll range', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await installCoachClock(page, '2027-02-04');
	await seedCoachSeason(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Hard ride', level: 1 })).toBeVisible();
	const results = [];
	for (const [width, height, font] of [
		[360, 640, 16],
		[360, 640, 20],
		[360, 844, 20],
		[390, 844, 20],
		[360, 480, 32]
	]) {
		await page.setViewportSize({ width, height });
		await page.evaluate((px) => (document.documentElement.style.fontSize = `${px}px`), font);
		await page.waitForTimeout(200);
		const metrics = await page.locator('.week-scroll').evaluate((el) => {
			const rect = el.getBoundingClientRect();
			const children = [...el.children].map((child) => {
				const box = child.getBoundingClientRect();
				return { top: box.top - rect.top, bottom: box.bottom - rect.top, height: box.height };
			});
			el.scrollTop = 1000;
			const maximumScrollTop = el.scrollTop;
			el.scrollTop = 0;
			return {
				clientHeight: el.clientHeight,
				scrollHeight: el.scrollHeight,
				rectHeight: rect.height,
				maximumScrollTop,
				data: el.dataset.overflow,
				children,
				flex: getComputedStyle(el).flex,
				minHeight: getComputedStyle(el).minHeight,
				overflow: getComputedStyle(el).overflowY
			};
		});
		results.push({ width, height, font, metrics });
	}
	writeFileSync(
		'proposals/home-refresh-scroll/week-rounding.json',
		JSON.stringify(results, null, 2)
	);
	console.log(JSON.stringify(results, null, 2));
});
