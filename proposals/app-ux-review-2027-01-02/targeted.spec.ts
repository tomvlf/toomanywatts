// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installCoachClock, seedCoachSeason } from '../../e2e/fixtures/coach-season';
import { closeOptions, openOptions } from '../../e2e/ride';
import { audit, outDir, preferences, records } from './audit';

test.use({ locale: 'en-GB', timezoneId: 'UTC' });
test.afterAll(() => writeFileSync(join(outDir, 'targeted.json'), JSON.stringify(records, null, 2)));

async function startWorkout(page: Page): Promise<void> {
	await preferences(page, 'sage', 16);
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('250');
	await closeOptions(page);
	await page
		.getByRole('button', { name: /^Start (?!Free|Outside)/ })
		.first()
		.click();
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible({
		timeout: 30_000
	});
}

/** Read the ride without actionability waits, including controls hidden by a container query. */
async function rideState(page: Page) {
	return page.evaluate(() => {
		const box = (selector: string) => {
			const el = document.querySelector<HTMLElement>(selector);
			if (!el) return null;
			const rect = el.getBoundingClientRect();
			const style = getComputedStyle(el);
			return {
				display: style.display,
				visibility: style.visibility,
				x: rect.x,
				y: rect.y,
				width: rect.width,
				height: rect.height,
				text: (el.textContent ?? '').replace(/\s+/g, ' ').trim()
			};
		};
		return {
			title: document.querySelector('.record h2')?.textContent ?? null,
			buttons: Array.from(document.querySelectorAll<HTMLButtonElement>('.record button')).map(
				(button) => ({
					name: button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
					width: button.getBoundingClientRect().width,
					height: button.getBoundingClientRect().height,
					display: getComputedStyle(button).display
				})
			),
			main: box('.record .deck .main'),
			volume: box('.record .vol'),
			slider: box('#record-slider'),
			viewport: { width: innerWidth, height: innerHeight }
		};
	});
}

test('landscape workout: measure the intensity slider and main button', async ({ page }) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 844, height: 390 });
	await startWorkout(page);
	const before = await rideState(page);
	await audit(page, null, {
		label: 'targeted-landscape-workout',
		ride: true,
		wait: 200,
		ax: true
	});
	records.push({ label: 'targeted-landscape-slider', before });
});

test('after the last prescribed step: measure Pause and Space', async ({ page }) => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await startWorkout(page);
	const transitions: unknown[] = [];
	for (let index = 0; index < 30; index++) {
		const state = await rideState(page);
		transitions.push({
			index,
			title: state.title,
			buttons: state.buttons.map((button) => button.name)
		});
		if (state.buttons.some((button) => button.name === 'Finish')) break;
		const skipped = await page.evaluate(() => {
			const skip = Array.from(document.querySelectorAll<HTMLButtonElement>('.record button')).find(
				(button) => button.getAttribute('aria-label') === 'Skip'
			);
			if (!skip) return false;
			skip.click();
			return true;
		});
		if (!skipped) break;
		await page.waitForTimeout(350);
	}
	const before = await rideState(page);
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await page.keyboard.press('Space');
	await page.waitForTimeout(400);
	const after = {
		state: await rideState(page),
		pausedVisible: await page
			.getByRole('region', { name: 'Ride paused', exact: true })
			.isVisible()
			.catch(() => false),
		url: page.url()
	};
	await audit(page, null, {
		label: 'targeted-workout-done-after-space',
		ride: true,
		wait: 200,
		ax: true
	});
	records.push({ label: 'targeted-workout-done-keyboard', transitions, before, after });
});

test('year heatmap: measure every day cell', async ({ page }) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await preferences(page, 'sage', 16);
	await installCoachClock(page, '2027-02-04');
	await seedCoachSeason(page);
	await page.goto('/activities?unit=year&day=2027-02-04');
	await page.getByRole('button', { name: /^Numbers/ }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible({ timeout: 30_000 });
	const region = dialog.getByRole('region', { name: /activity heatmap/ });
	await expect(region).toBeVisible();
	const cells = await region.locator('button[data-day]').evaluateAll((elements) => {
		const sizes = elements.map((el) => {
			const rect = el.getBoundingClientRect();
			return { day: el.getAttribute('data-day'), width: rect.width, height: rect.height };
		});
		return {
			count: sizes.length,
			minimumWidth: Math.min(...sizes.map((size) => size.width)),
			maximumWidth: Math.max(...sizes.map((size) => size.width)),
			minimumHeight: Math.min(...sizes.map((size) => size.height)),
			maximumHeight: Math.max(...sizes.map((size) => size.height)),
			under24: sizes.filter((size) => size.width < 24 || size.height < 24).length,
			under44: sizes.filter((size) => size.width < 44 || size.height < 44).length,
			examples: sizes.slice(0, 5)
		};
	});
	await audit(page, null, { label: 'targeted-year-heatmap', wait: 200, ax: true });
	records.push({ label: 'targeted-year-heatmap-cells', cells });
});

test('blocked Chat starters: measure disabled styling', async ({ page }) => {
	test.setTimeout(90_000);
	await preferences(page, 'sage', 16);
	await page.goto('/chat');
	const starters = page.locator('.starts button');
	await expect(starters.first()).toBeVisible({ timeout: 30_000 });
	const styling = await starters.evaluateAll((elements) =>
		elements.map((el) => {
			const button = el as HTMLButtonElement;
			const style = getComputedStyle(button);
			const icon = button.querySelector('svg');
			return {
				text: button.textContent?.trim(),
				disabled: button.disabled,
				opacity: style.opacity,
				color: style.color,
				cursor: style.cursor,
				iconColor: icon ? getComputedStyle(icon).color : null,
				height: button.getBoundingClientRect().height
			};
		})
	);
	await audit(page, null, { label: 'targeted-chat-blocked', wait: 200, ax: true });
	records.push({ label: 'targeted-chat-blocked-starters', styling });
});
