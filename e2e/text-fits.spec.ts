// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';

/**
 * French and Dutch words are longer than English ones. On the main pages no text may run out of
 * the screen or be cut off by the box around it. A row that scrolls sideways is fine. And no
 * English sentence or word may stand between them.
 */

/** The pages with the most words on a picture or in a narrow column. */
const PAGES = [
	'/',
	'/coach',
	'/calendar',
	'/library',
	'/activities',
	'/athlete',
	'/time-machine',
	'/player',
	'/settings'
];

/** The texts on screen that are cut off sideways, with the number of pixels that are missing. */
function cutTexts(): string[] {
	const cut: string[] = [];
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const text = walker.currentNode.textContent?.trim();
		const own = walker.currentNode.parentElement;
		if (!text || !own || own.closest('.visually-hidden, svg, select, script, style')) continue;
		if (!own.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
		const range = document.createRange();
		range.selectNodeContents(walker.currentNode);
		const box = range.getBoundingClientRect();
		// Words for screen readers only are one pixel in size; the skip link waits above the page.
		if (own.clientWidth === 1 || box.width === 0 || box.bottom < 0) continue;
		// A page that still loads has not shown its words yet.
		if (/^(Chargement|Laden)…$/.test(text)) cut.push(text);
		let left = 0;
		let right = innerWidth;
		let scrolls = false;
		for (let at: Element | null = own; at && at !== document.body; at = at.parentElement) {
			const overflow = getComputedStyle(at).overflowX;
			if (overflow === 'visible') continue;
			if (overflow !== 'hidden' && overflow !== 'clip' && at.scrollWidth > at.clientWidth + 1) {
				scrolls = true;
				break;
			}
			const edge = at.getBoundingClientRect();
			left = Math.max(left, edge.left);
			right = Math.min(right, edge.right);
		}
		// Names in the folded menu are hidden as a whole, on purpose.
		if (box.left >= right || box.right <= left) continue;
		const missing = Math.max(left - box.left, box.right - right);
		if (!scrolls && missing > 2) cut.push(`"${text.slice(0, 40)}" ${Math.round(missing)}px`);
	}
	return cut;
}

/**
 * The texts on screen with an English word in them. Only words that mean nothing in French or
 * Dutch count, so a name such as "Sweet spot" or "Over-unders" may stay.
 */
function englishTexts(): string[] {
	const english =
		/(^|[^\p{L}’'-])(the|your|you|and|with|from|this|that|are|not|have|has|been|will|when|than|only|every|each|rides?|runs?|days|today|tomorrow|yesterday|hard|easy|done|planned|cannot|needs|hours?|months?|years?|climbs?|threshold|heart|rate|speed|pace|unnamed|saved|missing|unavailable|failed|steady|mixed)(?![\p{L}’'-])/iu;
	const found: string[] = [];
	for (const element of document.querySelectorAll('body *')) {
		if (element.matches('script, style, noscript') || !element.checkVisibility()) continue;
		const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
		const texts = [
			own.map((node) => node.textContent).join(' '),
			...['aria-label', 'title', 'placeholder'].map((name) => element.getAttribute(name) ?? '')
		];
		found.push(...texts.map((text) => text.trim()).filter((text) => english.test(text)));
	}
	return found;
}

for (const language of ['fr', 'nl'])
	for (const [width, height] of [
		[360, 640],
		[390, 844],
		[844, 390],
		[1392, 850]
	] as const)
		test(`no ${language} text is cut off at ${width} by ${height}`, async ({ page }) => {
			test.slow();
			await page.setViewportSize({ width, height });
			await installCoachClock(page);
			await seedCoachSeason(page);
			await page.evaluate((value) => localStorage.setItem('tmw.language', value), language);
			for (const path of PAGES) {
				await page.goto(path);
				await expect(page.locator('html')).toHaveAttribute('lang', language);
				await expect(page.locator('main')).toBeVisible();
				// The dev server's service-worker banner is not present in the installed app.
				await page.addStyleTag({
					content: 'main > .shell-notices > p { display: none !important; }'
				});
				await expect.poll(() => page.evaluate(cutTexts), { message: path }).toEqual([]);
				await expect.poll(() => page.evaluate(englishTexts), { message: path }).toEqual([]);
				// The time machine's picture never scrolls, so its last row has to fit as well.
				if (path === '/time-machine')
					await expect
						.poll(() => page.locator('.art').evaluate((el) => el.scrollHeight - el.clientHeight))
						.toBe(0);
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
					path
				).toBeLessThanOrEqual(0);
			}
		});
