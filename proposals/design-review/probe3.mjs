// SPDX-License-Identifier: Apache-2.0
// Probe: interactive patterns — mobile More sheet, workouts Customize drawer, focus visibility
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

// More sheet
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForTimeout(1200);
const more = page.locator('button, a', { hasText: 'More' }).first();
await more.click();
await page.waitForTimeout(600);
await page.screenshot({ path: 'proposals/design-review/screenshots/mobile-more-sheet.png' });
const sheetInfo = await page.evaluate(() => {
	const dialog = document.querySelector('dialog[open], [role="dialog"]');
	return dialog ? { tag: dialog.tagName, text: dialog.innerText.slice(0, 200) } : 'no dialog found';
});
console.log('MORE SHEET:', JSON.stringify(sheetInfo));
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// Customize drawer on /workouts
await page.goto(BASE + '/workouts', { waitUntil: 'load' });
await page.waitForTimeout(1200);
const customize = page.locator('button', { hasText: 'Customize' }).first();
await customize.click();
await page.waitForTimeout(600);
await page.screenshot({ path: 'proposals/design-review/screenshots/mobile-customize-drawer.png' });
const drawerInfo = await page.evaluate(() => {
	const dialog = document.querySelector('dialog[open]');
	return dialog ? { open: true, text: dialog.innerText.slice(0, 200) } : 'no open dialog';
});
console.log('CUSTOMIZE:', JSON.stringify(drawerInfo));

// Focus visibility: tab from top of home
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForTimeout(1000);
await page.keyboard.press('Tab');
await page.keyboard.press('Tab');
const focused = await page.evaluate(() => {
	const el = document.activeElement;
	const cs = getComputedStyle(el);
	return { tag: el.tagName, text: (el.innerText || '').slice(0, 30), outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor };
});
console.log('FOCUS:', JSON.stringify(focused));
await page.screenshot({ path: 'proposals/design-review/screenshots/mobile-focus.png' });

await browser.close();
