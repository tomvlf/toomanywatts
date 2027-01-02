// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from '../../e2e/fixtures/coach-season';
import { pauseRide, startRide, useSimulator } from '../../e2e/ride';
import { audit, outDir, preferences, records, writeResults } from './audit';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

test.use({ locale: 'en-GB', timezoneId: 'UTC' });
test.afterAll(() => writeResults());

const slug = (route: string) =>
	route === '/'
		? 'home'
		: route
				.replace(/^\/+/, '')
				.replace(/[^a-zA-Z0-9_-]+/g, '-')
				.replace(/^-|-$/g, '') || 'route';

const ROUTES = [
	'/',
	'/coach',
	'/calendar',
	'/activities',
	'/activity/recording-2027-02-02',
	'/athlete',
	'/time-machine',
	'/chat',
	'/library',
	'/editor',
	'/player',
	'/settings',
	'/climbs',
	'/heatmap',
	'/routes',
	'/privacy'
];

async function seeded(page: Page, scheme = 'sage', font = 16): Promise<void> {
	await preferences(page, scheme, font);
	await installCoachClock(page, '2027-02-04');
	await seedCoachSeason(page);
}

async function focusState(page: Page) {
	return page.evaluate(() => {
		const el = document.activeElement as HTMLElement | null;
		if (!el) return null;
		const style = getComputedStyle(el);
		const rect = el.getBoundingClientRect();
		const dialog = el.closest('dialog');
		return {
			tag: el.tagName.toLowerCase(),
			text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
			ariaLabel: el.getAttribute('aria-label'),
			class: typeof el.className === 'string' ? el.className : '',
			insideDialog: !!dialog,
			dialog: dialog?.getAttribute('aria-label') ?? null,
			outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
			rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
		};
	});
}

test('welcome and first-use empty states', async ({ page }) => {
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.waitForURL(/\/welcome\/?$/, { timeout: 30_000 });
	await audit(page, '/welcome', { label: 'welcome-390x844', wait: 500, ax: true });
	await page.setViewportSize({ width: 1392, height: 850 });
	await audit(page, '/welcome', { label: 'welcome-1392x850', wait: 500, full: true });

	await preferences(page, 'sage', 16);
	await page.setViewportSize({ width: 390, height: 844 });
	for (const route of ROUTES) {
		await audit(page, route, {
			label: `empty-390x844-${slug(route)}`,
			wait: ['/climbs', '/heatmap', '/routes'].includes(route) ? 2400 : 1400,
			ax: [
				'/',
				'/coach',
				'/activities',
				'/athlete',
				'/time-machine',
				'/player',
				'/settings'
			].includes(route),
			full: ['/settings', '/privacy', '/library'].includes(route)
		});
	}
});

for (const viewport of [
	{ width: 360, height: 640 },
	{ width: 390, height: 844 },
	{ width: 768, height: 1024 },
	{ width: 1392, height: 850 }
]) {
	test(`seeded season at ${viewport.width}x${viewport.height}`, async ({ page }) => {
		test.setTimeout(360_000);
		await page.setViewportSize(viewport);
		await seeded(page);
		const prefix = `season-${viewport.width}x${viewport.height}`;
		for (const route of ROUTES) {
			await audit(page, route, {
				label: `${prefix}-${slug(route)}`,
				wait: ['/climbs', '/heatmap', '/routes'].includes(route)
					? 2400
					: ['/activity/recording-2027-02-02', '/time-machine'].includes(route)
						? 2000
						: 1400,
				ax:
					viewport.width === 390 &&
					[
						'/',
						'/coach',
						'/calendar',
						'/activities',
						'/activity/recording-2027-02-02',
						'/athlete',
						'/time-machine',
						'/player',
						'/settings'
					].includes(route),
				full: viewport.width === 390 && ['/settings', '/privacy', '/library'].includes(route)
			});
		}
	});
}

for (const item of [
	{ scheme: 'slate', font: 16, width: 390, height: 844, name: 'dark-390x844' },
	{ scheme: 'sage', font: 20, width: 360, height: 640, name: 'text125-360x640' },
	{ scheme: 'sage', font: 32, width: 360, height: 640, name: 'text200-360x640' }
]) {
	test(`scheme and text ${item.name}`, async ({ page }) => {
		test.setTimeout(300_000);
		await page.setViewportSize({ width: item.width, height: item.height });
		await seeded(page, item.scheme, item.font);
		for (const route of ROUTES.filter((route) =>
			[
				'/',
				'/coach',
				'/calendar',
				'/activities',
				'/activity/recording-2027-02-02',
				'/athlete',
				'/time-machine',
				'/player',
				'/settings'
			].includes(route)
		)) {
			await audit(page, route, {
				label: `${item.name}-${slug(route)}`,
				font: item.font,
				wait: route === '/activity/recording-2027-02-02' ? 2000 : 1400,
				full: route === '/settings'
			});
		}
	});
}

test('keyboard order, focus return, sheets and reduced motion', async ({ page }) => {
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await seeded(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Hard ride', level: 1 })).toBeVisible({
		timeout: 30_000
	});
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	const tabStops = [];
	for (let index = 0; index < 18; index++) {
		await page.keyboard.press('Tab');
		tabStops.push(await focusState(page));
	}
	records.push({ label: 'keyboard-home-tab-order', tabStops });

	await page.getByRole('button', { name: 'Train', exact: true }).click();
	const train = page.getByRole('dialog', { name: 'Train', exact: true });
	await expect(train).toBeVisible();
	await page.waitForTimeout(350);
	const trainOpen = await focusState(page);
	await page.screenshot({ path: join(outDir, 'shots', 'sheet-train-390x844.png') });
	await page.keyboard.press('Escape');
	await page.waitForTimeout(400);
	const trainClosed = await focusState(page);
	records.push({ label: 'keyboard-train-sheet', trainOpen, trainClosed });

	await page.goto('/settings#colors');
	const colors = page.getByRole('dialog', { name: 'Color scheme', exact: true });
	await expect(colors).toBeVisible({ timeout: 30_000 });
	await page.waitForTimeout(350);
	const settingsOpen = await focusState(page);
	await page.screenshot({ path: join(outDir, 'shots', 'sheet-colors-390x844.png') });
	await page.keyboard.press('Escape');
	await page.waitForTimeout(400);
	records.push({
		label: 'keyboard-settings-sheet',
		settingsOpen,
		settingsClosed: await focusState(page),
		urlAfterEscape: page.url()
	});

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	await page.getByRole('button', { name: 'Train', exact: true }).click();
	await expect(train).toBeVisible();
	const reduced = await train.evaluate((dialog) => {
		const style = getComputedStyle(dialog);
		return {
			transitionDuration: style.transitionDuration,
			animationDuration: style.animationDuration,
			scrollBehavior: style.scrollBehavior,
			focus: dialog.contains(document.activeElement)
		};
	});
	records.push({ label: 'reduced-motion-train-sheet', reduced });
	await page.keyboard.press('Escape');
	writeFileSync(join(outDir, 'keyboard.json'), JSON.stringify(records.slice(-4), null, 2));
});

test('simulated free ride: live, paused and finish screens', async ({ page }) => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 360, height: 640 });
	await preferences(page, 'sage', 16);
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible({
		timeout: 30_000
	});
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible({
		timeout: 30_000
	});
	await page.waitForTimeout(2200);
	await audit(page, null, { label: 'ride-live-360x640', ride: true, wait: 200, ax: true });
	await pauseRide(page);
	await audit(page, null, { label: 'ride-paused-360x640', ride: true, wait: 200, ax: true });
	await page.getByRole('button', { name: 'Finish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Save ride', exact: true })).toBeVisible({
		timeout: 30_000
	});
	await audit(page, null, { label: 'ride-finish-360x640', ride: true, wait: 200, ax: true });
});
