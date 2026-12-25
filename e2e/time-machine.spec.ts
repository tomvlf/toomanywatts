// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { recordings, seedAthlete, thresholds, TODAY } from './fixtures/athlete-year';

const empty = 'Ride for a month, then meet yourself here';
const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const day = (page: Page) => page.getByRole('slider', { name: 'Compare with' });
/** Today's score and the other day's. */
const score = (page: Page) => page.getByRole('tabpanel').getByRole('definition');
const quick = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function open(page: Page, rows?: Parameters<typeof seedAthlete>[1]) {
	await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
	await page.goto('/time-machine');
	await expect(page.getByText(empty)).toBeVisible();
	if (!rows) return;
	await seedAthlete(page, rows);
	await page.reload();
	await expect(tab(page, 'Numbers')).toBeVisible();
}
const year = () => ({ recordings: recordings(), thresholds: thresholds() });

test('an empty app says how to start, without tabs', async ({ page }) => {
	await open(page);
	await expect(page.getByRole('tab')).toHaveCount(0);
	await page.getByRole('main').getByRole('link', { name: 'Activities' }).click();
	await expect(page).toHaveURL(/\/activities(\?|$)/);
});

for (const [name, width, height] of [
	['a phone', 390, 844],
	['a small phone', 360, 640],
	['a desktop', 1392, 850]
] as const)
	test(`opens from the menu on ${name} and shows three comparisons`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await open(page, year());
		await page.goto('/athlete');
		if (width > 1000)
			await page
				.getByRole('navigation', { name: 'Main' })
				.getByRole('link', { name: 'Time machine' })
				.click();
		else
			await page
				.getByRole('navigation', { name: 'Athlete pages' })
				.getByRole('link', { name: 'Time machine' })
				.click();
		await expect(page).toHaveTitle('Time machine');

		// Numbers: a real table, won row by row, opened on a year ago.
		await expect(quick(page, 'Year ago')).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByRole('row', { name: /FTP/ })).toHaveText(/255, better\s*FTP\s*232/);
		await expect(page.getByRole('tabpanel').getByRole('row')).toHaveCount(8);
		await expect(score(page)).toHaveText(['7', '0']);

		await tab(page, 'Climbs').click();
		await expect(score(page)).toHaveText([/^1:\d\d:\d\d$/, /^1:\d\d:\d\d$/]);
		await expect(page.getByText(/^Today is \d+:\d\d faster$/)).toBeAttached();
		await expect(page.getByText('21 km, 1569 m up, estimate')).toBeVisible();
		await quick(page, 'Mur de Huy').click();
		await expect(score(page)).toHaveText([/^\d:\d\d$/, /^\d:\d\d$/]);

		await tab(page, 'How long').click();
		const effort = page.getByRole('slider', { name: 'Effort' });
		await expect(effort).toHaveAttribute(
			'aria-valuetext',
			/^251 W, Hard\. Today .+, a year ago .+$/
		);
		await effort.press('End');
		await expect(score(page)).toHaveText(['5 s', '< 5 s']);
		await effort.press('Home');
		await expect(score(page)).toHaveText(['4 h +', '4 h +']);

		// Nothing sticks out sideways, and everything to tap is big enough.
		const wide = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(wide).toBe(0);
		for (const target of await page.locator('.time button, .time label').all()) {
			const box = (await target.boundingBox())!;
			expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
		}
		if (height > 700) {
			// One screen: the days are in sight without scrolling.
			await expect(quick(page, 'Month ago')).toBeInViewport({ ratio: 1 });
			const main = page.locator('#main-content');
			const notice = await main.getByRole('alert').count();
			if (!notice)
				expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(
					1
				);
		}
	});

test('tabs and days work from the keyboard, and the day stays when the tab changes', async ({
	page
}) => {
	await open(page, year());
	await tab(page, 'Numbers').focus();
	await page.keyboard.press('ArrowRight');
	await expect(tab(page, 'Climbs')).toBeFocused();
	await expect(tab(page, 'Climbs')).toHaveAttribute('aria-selected', 'true');
	await expect(tab(page, 'Numbers')).toHaveAttribute('tabindex', '-1');
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	await expect(tab(page, 'How long')).toBeFocused();

	await day(page).press('End');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '22 December 2026');
	await day(page).press('PageDown');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '12 December 2026');
	await expect(page.getByRole('term')).toHaveText(['Today', '12 December']);
	await tab(page, 'Climbs').click();
	await expect(day(page)).toHaveAttribute('aria-valuetext', '12 December 2026');
	await quick(page, 'Month ago').click();
	await expect(day(page)).toHaveAttribute('aria-valuetext', '23 November 2026');
});

test('dragging along the year changes the other day at once', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Climbs').click();
	const box = (await day(page).boundingBox())!;
	await page.mouse.move(box.x + 2, box.y + 20);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 8 });
	await expect(day(page)).toHaveAttribute('aria-valuetext', /June 2026$/);
	await page.mouse.move(box.x + box.width + 50, box.y + 20, { steps: 4 });
	// Today is not another day.
	await expect(day(page)).toHaveAttribute('aria-valuetext', '22 December 2026');
	await page.mouse.up();
});

test('a run starts on its first known day, with races instead of climbs', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Climbs').click();
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(tab(page, 'Races')).toHaveAttribute('aria-selected', 'true');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '1 March 2026');
	await expect(quick(page, 'Year ago')).toBeDisabled();
	await quick(page, 'Marathon').click();
	await expect(score(page)).toHaveText([/^3:\d\d:\d\d$/, /^3:\d\d:\d\d$/]);
	// Before that day there is no other runner, and nothing is made up.
	await day(page).press('Home');
	await expect(score(page)).toHaveText([/^3:\d\d:\d\d$/, '--']);
	await expect(page.locator('.land .then')).toHaveCount(0);
	await expect(page.locator('.land .gap')).toHaveCount(0);
});

test('a ride without a weight asks for it, and one without FTP for that', async ({ page }) => {
	await open(page, { recordings: recordings(), thresholds: thresholds(false) });
	await tab(page, 'Climbs').click();
	await expect(score(page)).toHaveText(['--', '--']);
	await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveAttribute(
		'href',
		'/athlete'
	);
	await tab(page, 'How long').click();
	await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveCount(0);
});

test('a day before the first weight asks for an older one', async ({ page }) => {
	const late = thresholds(false).map((entry) =>
		entry.id === 'ride:2026-10-18' ? { ...entry, weightKg: 72.6 } : entry
	);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, { recordings: recordings(), thresholds: late });
	const link = page.getByRole('link', { name: 'Add an older weight' });
	await expect(link).toHaveCount(0);
	await tab(page, 'Climbs').click();
	await expect(score(page)).toHaveText([/^1:\d\d:\d\d$/, '--']);
	await expect(link).toHaveAttribute('href', '/athlete');
	// It covers neither the name nor today's rider, on any screen.
	await quick(page, 'Col du Galibier').click();
	for (const [width, height] of [
		[360, 640],
		[390, 844],
		[844, 390],
		[1392, 850]
	] as const) {
		await page.setViewportSize({ width, height });
		await expect
			.poll(async () => {
				const pill = (await link.boundingBox())!;
				const others = [page.locator('.land .name b'), page.locator('.land .rider.now')];
				const boxes = await Promise.all(others.map((other) => other.boundingBox()));
				return boxes.some(
					(box) =>
						!box ||
						(pill.x < box.x + box.width &&
							box.x < pill.x + pill.width &&
							pill.y < box.y + box.height &&
							box.y < pill.y + pill.height)
				);
			})
			.toBe(false);
	}
	await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveCount(0);
	await quick(page, 'Month ago').click();
	await expect(score(page)).toHaveText([/^1:\d\d:\d\d$/, /^1:\d\d:\d\d$/]);
	await expect(link).toHaveCount(0);
	await quick(page, 'Year ago').click();
	await tab(page, 'How long').click();
	await expect(link).toHaveCount(0);
	// Races need no weight.
	await tab(page, 'Climbs').click();
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(link).toHaveCount(0);
});

test('without FTP or long efforts the numbers stay, and the rest asks for the FTP', async ({
	page
}) => {
	const bare = recordings().map(({ performance: _, ...row }) => row);
	await open(page, { recordings: bare });
	await expect(page.getByRole('row', { name: /Fitness/ })).not.toContainText('--');
	await expect(page.getByRole('row', { name: /FTP/ })).toContainText('--');
	await expect(quick(page, 'Year ago')).toBeEnabled();
	for (const name of ['Climbs', 'How long']) {
		await tab(page, name).click();
		await expect(score(page)).toHaveText(['--', '--']);
		await expect(page.getByRole('link', { name: 'Add your FTP' })).toBeVisible();
	}
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(page.getByRole('link', { name: 'Add your threshold pace' })).toBeVisible();
});

test('the race runs once, and not at all with reduced motion', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Climbs').click();
	const gap = page.locator('.land .gap');
	await expect(gap).toBeHidden();
	await expect(gap).toBeVisible();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await quick(page, '40 km flat').click();
	await expect(gap).toBeVisible({ timeout: 300 });
});
