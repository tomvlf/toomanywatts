// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import { openSettings } from './settings-panel';

/** Import short GPX rides, a day apart, so the list is longer than a phone's screen. */
async function importRides(page: Page, count: number) {
	await openSettings(page, 'import');
	const files = Array.from({ length: count }, (_, index) => {
		const day = String(index + 1).padStart(2, '0');
		const point = (minute: number) =>
			`<trkpt lat="51.${100 + index}" lon="3.70${minute}"><ele>${10 + minute}</ele>` +
			`<time>2026-01-${day}T10:0${minute}:00Z</time></trkpt>`;
		return `<?xml version="1.0"?><gpx version="1.1" creator="e2e"><trk><name>Ride ${index + 1}</name><type>cycling</type><trkseg>${[0, 1, 2].map(point).join('')}</trkseg></trk></gpx>`;
	});
	for (const [index, gpx] of files.entries()) {
		await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
			name: `ride-${index + 1}.gpx`,
			mimeType: 'application/gpx+xml',
			buffer: Buffer.from(gpx, 'utf8')
		});
		// The map behind the panel counts what is saved.
		await expect(page.locator('main .number')).toHaveText(String(index + 1));
	}
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });

test('Back closes an open sheet and keeps the page', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto('/');
	const train = nav(page).getByRole('button', { name: 'Train' });
	await train.click();
	await page.getByRole('dialog', { name: 'Train' }).getByRole('link', { name: 'Library' }).click();
	await expect(page).toHaveURL(/\/library$/);

	await train.click();
	await expect(page.getByRole('dialog', { name: 'Train' })).toBeVisible();
	await page.goBack();
	await expect(page.getByRole('dialog', { name: 'Train' })).toBeHidden();
	await expect(page).toHaveURL(/\/library$/);

	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
	await page.goBack();
	await expect(page.getByRole('dialog', { name: 'Search' })).toBeHidden();
	await expect(page).toHaveURL(/\/library$/);

	// With nothing open, Back leaves as always.
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
});

test('Back from an activity returns to the same place in the list', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 600 });
	await importRides(page, 14);
	await page.goto('/');
	await nav(page).getByRole('link', { name: 'Activities' }).click();
	const list = page.getByRole('region', { name: 'Activities', exact: true });
	const links = list.getByRole('link');
	const top = () => list.evaluate((element) => element.scrollTop);
	await expect(links).toHaveCount(14);
	await links.nth(12).hover();
	const before = await top();
	expect(before).toBeGreaterThan(100);

	await links.nth(12).click();
	await expect(page).toHaveURL(/\/activity\//);
	await expect(page).toHaveTitle('Activity');
	await expect(nav(page).getByRole('link', { name: 'Activities' })).toHaveAttribute(
		'aria-current',
		'true'
	);
	// Walking through activities adds no steps on the way back.
	await page.getByRole('link', { name: /^Older/ }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Ride 1', exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/\/activities/);
	await expect(page).toHaveTitle('Activities');
	await expect.poll(top).toBe(before);
});

test('a detail page opened from outside the app goes back to the page it belongs to', async ({
	page
}) => {
	await page.goto('/editor');
	await expect(page).toHaveTitle('Workout editor');
	await expect(nav(page).getByRole('link', { name: 'Library' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await page.evaluate(() =>
		Object.defineProperty(window, 'navigation', { value: { canGoBack: false } })
	);
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/\/library$/);
	await expect(page).toHaveTitle('Library');
});

test('the Train sheet starts today’s session, or puts the free ride first', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await installCoachClock(page, '2027-02-04');
	await seedCoachSeason(page);
	await page.goto('/');
	const train = nav(page).getByRole('button', { name: 'Train' });
	const sheet = page.getByRole('dialog', { name: 'Train' });
	const records = page.getByRole('button', { name: /^Start / });
	await train.click();
	await sheet.getByRole('link', { name: /^Today Sweet spot .* 1\sh\s15$/ }).click();
	await expect(page).toHaveURL(/\/player$/);
	await expect(records.first()).toHaveAccessibleName(/Sweet spot/i);

	// The same choice again, with the start screen already open.
	await train.click();
	await sheet.getByRole('link', { name: 'Free ride' }).click();
	await expect(sheet).toBeHidden();
	await expect(records.first()).toHaveAccessibleName(/^Start free ride$/i);
	await expect(records.nth(1)).toHaveAccessibleName(/Sweet spot/i);
});

test('on a phone on its side Activities shows its views and its list', async ({ page }) => {
	await page.setViewportSize({ width: 844, height: 390 });
	await importRides(page, 2);
	await page.goto('/activities');
	await expect(page.getByRole('group', { name: 'Activities view' })).toBeInViewport({ ratio: 1 });
	await expect(
		page.getByRole('region', { name: 'Activities', exact: true }).getByRole('link').first()
	).toBeInViewport();
});
