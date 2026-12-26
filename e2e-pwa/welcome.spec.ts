// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

/** Nothing stored: somebody who was never here. */
test.use({ storageState: { cookies: [], origins: [] } });

const title = { name: 'Know what to ride today' };

test('a first visit starts at the welcome page, and the app opens from then on', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	await page.goto('/');
	await expect(page).toHaveURL(/\/welcome$/);
	await expect(page.getByRole('heading', title)).toBeVisible();
	expect(errors).toEqual([]);
	await page.getByRole('link', { name: 'Open the app' }).first().click();
	await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
	await expect(page).toHaveURL(/\/$/);

	// With the service worker in charge, `/` is the app and /welcome is still the welcome page.
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.goto('/welcome');
	await expect(page.getByRole('heading', title)).toBeVisible();
	await page.goto('/');
	await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
});

test('from the welcome page the app opens at once, and a link into the app stays there', async ({
	page,
	browser,
	baseURL
}) => {
	await page.goto('/welcome');
	await page.getByRole('link', { name: 'Open the app' }).last().click();
	await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

	const other = await browser.newPage({ baseURL });
	await other.goto('/library');
	await expect(other.getByRole('region', { name: 'Workouts', exact: true })).toBeVisible();
	await expect(other).toHaveURL(/\/library$/);
	await other.close();
});

test('somebody with the app from before the welcome page is not sent away', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('tmw.color-scheme', 'system'));
	await page.goto('/');
	await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
});

test('the welcome page works with the keyboard only and at 360 px', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await page.goto('/welcome');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await page.keyboard.press('Tab');
	const skip = page.getByRole('link', { name: 'Skip to content' });
	await expect(skip).toBeFocused();
	await expect(skip).toBeInViewport();
	const question = page.locator('summary').first();
	for (let i = 0; i < 40 && !(await question.evaluate((el) => el === document.activeElement)); i++)
		await page.keyboard.press('Tab');
	await expect(question).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByText('ANT+ does not work.')).toBeVisible();
});
