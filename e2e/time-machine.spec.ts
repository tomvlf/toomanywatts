// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { recordings, seedAthlete, thresholds, TODAY } from './fixtures/athlete-year';

const empty = 'Ride for a month, then meet yourself here';
const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const day = (page: Page) => page.getByRole('slider', { name: 'Compare with' });
/** The big words of the picture. */
const big = (page: Page) => page.locator('h1');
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

/** The painted land, and the lines over it, are as large as the picture. */
async function expectFullWidthDrawings(page: Page) {
	const art = await page.locator('#time-stage').boundingBox();
	expect(art).not.toBeNull();
	const canvas = page.locator('#time-stage canvas');
	await expect(canvas).toHaveCount(1);
	const drawings = page.locator('#time-stage > div > :is(canvas, svg[viewBox])');
	for (const drawing of await drawings.all()) {
		const box = await drawing.boundingBox();
		expect(box).not.toBeNull();
		expect(Math.abs(box!.width - art!.width)).toBeLessThan(1);
		// With large letters the picture may be higher than its frame, never lower.
		expect(box!.height).toBeGreaterThan(art!.height - 1);
	}
	// The worker paints it again after the page got another size.
	await expect(canvas).toHaveClass(/there/);
	await expect
		.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width / devicePixelRatio))
		.toBeCloseTo(art!.width, -1);
}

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
	test(`opens from the menu on ${name} and shows four comparisons`, async ({ page }) => {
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

		// Numbers: the words say who wins, and a real table stands behind the picture.
		await expect(quick(page, 'Year ago')).toHaveAttribute('aria-pressed', 'true');
		await expect(big(page)).toHaveText(/Stronger now/);
		await expect(page.getByText('7 of 7 numbers better')).toBeVisible();
		await expect(page.getByRole('row', { name: /FTP/ })).toHaveText(/232\s*FTP\s*255, better/);
		await expect(page.getByRole('tabpanel').getByRole('row')).toHaveCount(8);
		// The dev server's service-worker banner is not present in the installed app.
		await page.addStyleTag({ content: 'main > .shell-notices > p { display: none !important; }' });
		// The picture has room for the last row too.
		const bottom = (selector: string) =>
			page.locator(selector).evaluate((el) => el.getBoundingClientRect().bottom);
		expect(await bottom('#time-stage .pull li:last-child b')).toBeLessThanOrEqual(
			await bottom('#time-stage')
		);

		await tab(page, 'Climbs').click();
		await expect(big(page)).toHaveText(/\d+:\d\d(:\d\d)? faster/);
		await expect(page.getByText('21 km, 1569 m up, estimate')).toBeVisible();
		await page
			.locator('.spots')
			.getByRole('button', { name: /Mur de Huy/ })
			.click();
		await expect(big(page)).toHaveText(/\d+:\d\d(:\d\d)? (faster|slower)|As fast/);

		// Power opens at 20 minutes, and its three numbers add up.
		await tab(page, 'Power').click();
		const duration = page.getByRole('slider', { name: 'Duration' });
		await expect(page.getByText('Power for 20 min')).toBeVisible();
		const spoken = /^20 min\. Today (\d+) W\. A year ago (\d+) W$/;
		await expect(duration).toHaveAttribute('aria-valuetext', spoken);
		const [, today, before] = spoken.exec((await duration.getAttribute('aria-valuetext'))!)!;
		await expect(big(page)).toHaveText(new RegExp(`\\+${+today! - +before!} W$`));
		await expect(page.locator('.pin.now')).toHaveText(`Today ${today} W`);
		await expect(page.locator('.pin.then')).toHaveText(`A year ago ${before} W`);
		// A best effort is measured; four hours is read off the curve, and says so.
		await duration.press('Home');
		await expect(page.getByText('Power for 5 s')).toBeVisible();
		await expect(page.getByText(/^\d+ W, was \d+ W$/)).toBeVisible();
		await duration.press('End');
		await expect(page.getByText('Power for 4 h')).toBeVisible();
		await expect(page.getByText(/^\d+ W, was \d+ W, estimate$/)).toBeVisible();

		await tab(page, 'Bottles').click();
		await expect(big(page)).toHaveText(/(Fitter now|Fitter then|As fit)/);
		await expect(page.getByText(/^Fitness \d+, was \d+$/)).toBeVisible();

		// Nothing sticks out sideways, and everything to tap is big enough.
		const wide = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(wide).toBe(0);
		for (const target of await page.locator('.time button, .time label').all()) {
			const box = (await target.boundingBox())!;
			expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
		}
		if (width > 1000) {
			// Wide: the days stand beside the picture, in sight without scrolling.
			await expect(quick(page, 'Month ago')).toBeInViewport({ ratio: 1 });
		}
	});

test('keeps the comparison controls on the first screen on every tab', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, year());
	// The dev server's service-worker banner is not present in the installed app.
	await page.addStyleTag({ content: 'main > .shell-notices > p { display: none !important; }' });
	for (const viewport of [
		{ width: 360, height: 640 },
		{ width: 360, height: 740 },
		{ width: 360, height: 800 },
		{ width: 390, height: 844 },
		{ width: 844, height: 390 },
		{ width: 1392, height: 850 }
	]) {
		await page.setViewportSize(viewport);
		for (const name of ['Numbers', 'Climbs', 'Power', 'Bottles']) {
			await tab(page, name).click();
			const main = page.locator('main');
			const box = await main.boundingBox();
			expect(box).not.toBeNull();
			await expect.poll(() => main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
			await expect
				.poll(() =>
					page.locator('main > .time').evaluate((el) => el.scrollHeight - el.clientHeight)
				)
				.toBe(0);
			await expect
				.poll(() => page.locator('.art').evaluate((el) => el.scrollHeight - el.clientHeight))
				.toBe(0);
			await expectFullWidthDrawings(page);
			for (const label of ['Year ago', 'Best', 'Month ago']) {
				const target = await quick(page, label).boundingBox();
				expect(target).not.toBeNull();
				expect(target!.y).toBeGreaterThanOrEqual(box!.y);
				expect(target!.y + target!.height).toBeLessThanOrEqual(box!.y + box!.height);
			}
		}
	}
});

test('keeps the day controls reachable with enlarged text', async ({ page }) => {
	await open(page, year());
	await page.addStyleTag({ content: 'main > .shell-notices > p { display: none !important; }' });
	for (const viewport of [
		{ width: 360, height: 640 },
		{ width: 390, height: 844 }
	]) {
		await page.setViewportSize(viewport);
		await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
		for (const name of ['Numbers', 'Climbs', 'Power', 'Bottles']) {
			await tab(page, name).click();
			const main = page.locator('main');
			const box = await main.boundingBox();
			expect(box).not.toBeNull();
			await expect.poll(() => main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
			await expect
				.poll(() =>
					page.locator('main > .time').evaluate((el) => el.scrollHeight - el.clientHeight)
				)
				.toBe(0);
			await expect
				.poll(() => page.locator('.what').evaluate((el) => el.scrollWidth - el.clientWidth))
				.toBe(0);
			await expectFullWidthDrawings(page);
			for (const label of ['Year ago', 'Best', 'Month ago']) {
				const target = await quick(page, label).boundingBox();
				expect(target).not.toBeNull();
				expect(target!.y).toBeGreaterThanOrEqual(box!.y);
				expect(target!.y + target!.height).toBeLessThanOrEqual(box!.y + box!.height);
			}
		}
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
	await expect(tab(page, 'Bottles')).toBeFocused();

	await day(page).press('End');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '22 December 2026');
	await day(page).press('PageDown');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '12 December 2026');
	// The words name the other day.
	await expect(page.getByText('Today or 12 Dec')).toBeVisible();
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

test('sliding sideways over Power chooses another time', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Power').click();
	const duration = page.getByRole('slider', { name: 'Duration' });
	const box = (await duration.boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(box.x + 1, y, { steps: 5 });
	await expect(duration).toHaveAttribute('aria-valuetext', /^5 s\./);
	await page.mouse.move(box.x + box.width - 1, y, { steps: 5 });
	await expect(duration).toHaveAttribute('aria-valuetext', /^4 h\./);
	await page.mouse.up();
	await expect(page.getByText('Power for 4 h')).toBeVisible();

	// A run has the same tab in pace, from a minute.
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(tab(page, 'Pace')).toHaveAttribute('aria-selected', 'true');
	await duration.press('Home');
	await expect(page.getByText('Pace for 1 min')).toBeVisible();
	await expect(big(page)).toHaveText(/\d+ s\/km (faster|slower)|As fast/);
});

test('a run starts on its first known day, with races instead of climbs', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Climbs').click();
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(tab(page, 'Races')).toHaveAttribute('aria-selected', 'true');
	await expect(day(page)).toHaveAttribute('aria-valuetext', '1 March 2026');
	await expect(quick(page, 'Year ago')).toBeDisabled();
	await page
		.locator('.spots')
		.getByRole('button', { name: /Marathon/ })
		.click();
	await expect(big(page)).toHaveText(/\d+:\d\d(:\d\d)? (faster|slower)/);
	// Before that day there is no other runner, and nothing is made up.
	await day(page).press('Home');
	await expect(big(page)).toHaveText(/--/);
	await expect(page.locator('#time-stage .pin.then')).toHaveCount(0);
});

test('a ride without a weight asks for it, and one without FTP for that', async ({ page }) => {
	await open(page, { recordings: recordings(), thresholds: thresholds(false) });
	await tab(page, 'Climbs').click();
	await expect(big(page)).toHaveText(/--/);
	await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveAttribute(
		'href',
		'/athlete'
	);
	await tab(page, 'Power').click();
	await expect(page.getByRole('link', { name: 'Add your weight' })).toHaveCount(0);
});

test('a day before the first weight uses today’s, and says so', async ({ page }) => {
	const late = thresholds(false).map((entry) =>
		entry.id === 'ride:2026-10-18' ? { ...entry, weightKg: 72.6 } : entry
	);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, { recordings: recordings(), thresholds: late });
	await expect(page.getByRole('row', { name: /W per today’s kg/ })).toHaveText(/3\.20.*3\.51/s);
	await tab(page, 'Climbs').click();
	const note = page.getByText(/with today’s weight/);
	await expect(big(page)).toHaveText(/\d+:\d\d(:\d\d)? (faster|slower)/);
	await expect(note).toBeVisible();
	// From the first weight on, a day has its own.
	await quick(page, 'Month ago').click();
	await expect(note).toHaveCount(0);
	await quick(page, 'Year ago').click();
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(page.getByText(/today’s weight/)).toHaveCount(0);
});

test('without FTP or long efforts the numbers stay, and the rest asks for the FTP', async ({
	page
}) => {
	const bare = recordings().map(({ performance: _, ...row }) => row);
	await open(page, { recordings: bare });
	await expect(page.getByRole('row', { name: /Fitness/ })).not.toContainText('--');
	await expect(page.getByRole('row', { name: /FTP/ })).toContainText('--');
	await expect(quick(page, 'Year ago')).toBeEnabled();
	for (const name of ['Climbs', 'Power']) {
		await tab(page, name).click();
		await expect(big(page)).toHaveText(/--/);
		await expect(page.getByRole('link', { name: 'Add your FTP' })).toBeVisible();
	}
	await page.getByRole('radio', { name: 'Run' }).check({ force: true });
	await expect(page.getByRole('link', { name: 'Add your threshold pace' })).toBeVisible();
});

test('the race runs once, and not at all with reduced motion', async ({ page }) => {
	await open(page, year());
	await tab(page, 'Climbs').click();
	const name = page.locator('#time-stage .pin.now');
	/** Where the name of today is: it goes along with the rider. */
	const spot = () => name.evaluate((el) => (el as HTMLElement).style.translate);
	await expect(name).toBeVisible();
	const first = await spot();
	await page.waitForTimeout(300);
	// Without reduced motion the riders are still moving towards the flag.
	expect(await spot()).not.toBe(first);
	await page.waitForTimeout(1500);
	const settled = await spot();
	await page.waitForTimeout(300);
	expect(await spot()).toBe(settled);

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page
		.locator('.spots')
		.getByRole('button', { name: /40 km flat/ })
		.click();
	const still = await spot();
	await page.waitForTimeout(300);
	expect(await spot()).toBe(still);
});

test('#bottles in the address opens the Bottles tab, and a made-up name is ignored', async ({
	page
}) => {
	await open(page, year());
	await page.goto('/time-machine#bottles');
	await expect(tab(page, 'Bottles')).toHaveAttribute('aria-selected', 'true');
	await page.goto('/time-machine#made-up');
	await page.reload();
	await expect(tab(page, 'Numbers')).toHaveAttribute('aria-selected', 'true');
});

test('the sport chosen on one page is the sport of the next', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	await open(page, year());
	const run = page.getByRole('main').getByRole('radio', { name: 'Run', exact: true });
	const menu = page.getByRole('navigation', { name: 'Main' });
	await page.goto('/athlete');
	await run.check({ force: true });
	await menu.getByRole('link', { name: 'Time machine' }).click();
	await expect(page).toHaveTitle('Time machine');
	await expect(run).toBeChecked();
	await menu.getByRole('link', { name: 'Library' }).click();
	await expect(page.getByRole('button', { name: 'Run', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await menu.getByRole('link', { name: 'Train', exact: true }).click();
	await expect(page.getByRole('radio', { name: 'Run', exact: true })).toBeChecked();
});
