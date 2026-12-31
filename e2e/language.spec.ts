// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/**
 * The app speaks English, French and Dutch. The choice lives in Settings under Language,
 * applies at once, survives a reload, and follows the browser until the athlete picks one.
 * docs/i18n.md describes the pattern.
 */

/** The five tab labels and the Train button's name, in the language on screen. */
const tabs = (page: Page) => page.locator('nav.tabs');
const trainButton = (page: Page) => page.locator('nav.tabs button');

/** Pick a language in the Settings panel and wait for the page to re-mount in it. */
async function pick(page: Page, value: 'system' | 'en' | 'fr' | 'nl') {
	await page.goto('/settings#language');
	const panel = page.getByRole('dialog', { name: /Language|Langue|Taal/ });
	await expect(panel).toBeVisible({ timeout: 20000 });
	await panel.locator(`input[name="language"][value="${value}"]`).check();
	// The layout re-mounts the page in the new words; the panel reopens from the address.
	await expect(page.locator('nav.tabs')).toBeVisible({ timeout: 20000 });
}

test('switches the whole frame to French, keeps it across a reload, then Dutch', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await expect(tabs(page)).toContainText('Home');
	await expect(tabs(page)).toContainText('Activities');
	await expect(trainButton(page)).toHaveAttribute('aria-label', 'Train');
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	await pick(page, 'fr');
	await expect(tabs(page)).toContainText('Accueil');
	await expect(tabs(page)).toContainText('Activités');
	await expect(trainButton(page)).toHaveAttribute('aria-label', 'Séance');
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await expect(page).toHaveTitle('Réglages');

	await page.reload();
	await expect(tabs(page)).toContainText('Accueil');
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

	await pick(page, 'nl');
	await expect(tabs(page)).toContainText('Activiteiten');
	await expect(trainButton(page)).toHaveAttribute('aria-label', 'Training');
	await expect(page.locator('html')).toHaveAttribute('lang', 'nl');

	await pick(page, 'en');
	await expect(tabs(page)).toContainText('Home');
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('follows the browser languages until the athlete picks one', async ({ browser }) => {
	for (const [locale, word, lang] of [
		['fr-FR', 'Accueil', 'fr'],
		['nl-BE', 'Activiteiten', 'nl'],
		['de-DE', 'Home', 'en']
	] as const) {
		const context = await browser.newContext({
			locale,
			viewport: { width: 390, height: 844 }
		});
		const page = await context.newPage();
		await page.goto('/');
		await expect(tabs(page)).toContainText(word);
		await expect(page.locator('html')).toHaveAttribute('lang', lang);
		await context.close();
	}
});

test('a stored choice wins over the browser languages', async ({ browser }) => {
	const context = await browser.newContext({
		locale: 'fr-FR',
		viewport: { width: 390, height: 844 }
	});
	await context.addInitScript(() => localStorage.setItem('tmw.language', 'nl'));
	const page = await context.newPage();
	await page.goto('/');
	await expect(tabs(page)).toContainText('Activiteiten');
	await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
	await context.close();
});
