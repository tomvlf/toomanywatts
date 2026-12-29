//
// Final source verification for proposals/home-refresh-scroll.
// Copy to e2e/zz-home-verify.spec.ts and run:
//   E2E_PORT=5188 E2E_WORKERS=1 npm run test:e2e -- e2e/zz-home-verify.spec.ts
// Delete the e2e copy afterwards. JSON and screenshots stay in this proposal directory.
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';

test.use({ timezoneId: 'UTC' });

const out = 'proposals/home-refresh-scroll';
const heights = [480, 540, 568, 640, 740, 844];
const fonts = [16, 20, 24, 32];
const modes = ['shell', 'tall'] as const;
type Mode = (typeof modes)[number];
type Case = { width: number; height: number; font: number; mode: Mode };

const cases: Case[] = heights.flatMap((height) =>
	fonts.flatMap((font) => modes.map((mode) => ({ width: 360, height, font, mode })))
);
for (const [width, height] of [
	[320, 640],
	[390, 844],
	[844, 390],
	[1392, 850]
]) {
	for (const font of width === 1392 ? [16, 20] : [20, 32])
		for (const mode of modes) cases.push({ width, height, font, mode });
}

const shots = new Set([
	'360x480-20-shell',
	'360x480-20-tall',
	'360x480-32-tall',
	'360x640-16-shell',
	'360x640-20-shell',
	'360x640-20-tall',
	'360x640-24-shell',
	'360x640-32-tall',
	'390x844-20-shell',
	'390x844-32-tall',
	'844x390-20-tall',
	'1392x850-16-shell',
	'1392x850-16-tall'
]);

async function seedHome(page: Page) {
	await installCoachClock(page, '2027-02-04');
	await seedCoachSeason(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Hard ride', level: 1 })).toBeVisible();
}

async function installReloadProbe(page: Page) {
	await page.addInitScript(() => {
		window.addEventListener('DOMContentLoaded', () => {
			const font = Number(sessionStorage.getItem('home-verify-font') ?? '16');
			document.documentElement.style.fontSize = `${font}px`;
			const tall = sessionStorage.getItem('home-verify-mode') === 'tall';
			const install = () => {
				const home = document.querySelector('main > .home');
				if (!home) return false;
				const old = document.querySelector('[data-home-verify]');
				if (tall && !old) {
					const notice = document.createElement('p');
					notice.dataset.homeVerify = 'true';
					notice.setAttribute('role', 'alert');
					notice.textContent =
						'A long app notice that must remain readable while the rider starts today. '.repeat(12);
					home.before(notice);
				} else if (!tall && old) old.remove();
				return true;
			};
			if (install()) return;
			const observer = new MutationObserver(() => {
				if (install()) observer.disconnect();
			});
			observer.observe(document.documentElement, { childList: true, subtree: true });
		});
	});
}

async function measure(page: Page) {
	return page.evaluate(() => {
		const main = document.querySelector('main') as HTMLElement;
		const home = document.querySelector('.home') as HTMLElement;
		const room = document.querySelector('.room') as HTMLElement;
		const card = document.querySelector('.card') as HTMLElement;
		const week = document.querySelector('.week-scroll') as HTMLElement | null;
		const actions = document.querySelector('.act') as HTMLElement | null;
		const start = [...main.querySelectorAll('button')].find(
			(button) => button.textContent?.trim() === 'Start'
		) as HTMLElement | undefined;
		const box = (el: HTMLElement | null | undefined) => {
			if (!el) return null;
			const rect = el.getBoundingClientRect();
			return { top: rect.top, bottom: rect.bottom, height: rect.height };
		};
		const mainBox = box(main)!;
		const roomBox = box(room)!;
		const cardBox = box(card)!;
		const startBox = box(start);
		const weekBox = box(week);
		const actionsBox = box(actions);
		const inside = (
			inner: { top: number; bottom: number } | null,
			outer: { top: number; bottom: number }
		) => !!inner && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
		const notices = [...main.children]
			.filter(
				(el): el is HTMLElement =>
					el instanceof HTMLElement &&
					(el.classList.contains('shell-notices') || el.matches('p[role="alert"]')) &&
					el.getBoundingClientRect().height > 0
			)
			.map((el) => {
				const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
				let firstLineVisible = true;
				let node: Node | null;
				while ((node = walker.nextNode())) {
					if (!node.textContent?.trim()) continue;
					const range = document.createRange();
					range.selectNodeContents(node);
					const line = range.getClientRects()[0];
					const bounds = el.getBoundingClientRect();
					firstLineVisible =
						!!line && line.top >= bounds.top - 1 && line.bottom <= bounds.bottom + 1;
					break;
				}
				return {
					name: el.className || el.tagName,
					client: el.clientHeight,
					scroll: el.scrollHeight,
					top: el.scrollTop,
					line: parseFloat(getComputedStyle(el).lineHeight),
					overflow: getComputedStyle(el).overflowY,
					firstLineVisible
				};
			});
		const titleBox = box(document.querySelector('.home h1'));
		const pictureBox = box(document.querySelector('.pic'));
		const titleVisible =
			!!titleBox &&
			titleBox.height > 0 &&
			!!pictureBox &&
			inside(titleBox, pictureBox) &&
			(!!document.querySelector('.pic.wide') || titleBox.bottom <= cardBox.top + 1);
		const doc = document.scrollingElement as HTMLElement;
		let maximumWeekScroll = 0;
		if (week) {
			week.scrollTop = 1000;
			maximumWeekScroll = week.scrollTop;
			week.scrollTop = 0;
		}
		card.scrollTop = 1000;
		const maximumCardScroll = card.scrollTop;
		card.scrollTop = 0;
		return {
			docOverflow: doc.scrollHeight - doc.clientHeight,
			mainOverflow: main.scrollHeight - main.clientHeight,
			homeHeight: home.getBoundingClientRect().height,
			cardOverflow: card.scrollHeight - card.clientHeight,
			maximumCardScroll,
			cardOverflowStyle: getComputedStyle(card).overflowY,
			cardInsideRoom: inside(cardBox, roomBox),
			pictureFoot:
				room.clientHeight - card.offsetHeight - (parseFloat(getComputedStyle(card).bottom) || 0),
			weekOverflow: week ? week.scrollHeight - week.clientHeight : 0,
			maximumWeekScroll,
			weekOverflowStyle: week ? getComputedStyle(week).overflowY : '',
			weekClientHeight: week ? week.clientHeight : 0,
			weekDisplay: week ? getComputedStyle(week).display : '',
			startInside: inside(startBox, mainBox) && inside(startBox, cardBox),
			noOverlap:
				!weekBox ||
				!actionsBox ||
				weekBox.bottom <= actionsBox.top + 1 ||
				actionsBox.bottom <= weekBox.top + 1,
			titleVisible,
			notices
		};
	});
}

test('verifies the final Home source across reload sizes and notices', async ({ page }) => {
	test.setTimeout(240_000);
	await seedHome(page);
	await installReloadProbe(page);
	const results: Array<
		Case & {
			metrics: Awaited<ReturnType<typeof measure>>;
			failures: string[];
			titleFallback: boolean;
		}
	> = [];
	for (const [index, item] of cases.entries()) {
		await page.setViewportSize({ width: item.width, height: item.height });
		await page.evaluate(
			({ font, mode }) => {
				sessionStorage.setItem('home-verify-font', String(font));
				sessionStorage.setItem('home-verify-mode', mode);
			},
			{ font: item.font, mode: item.mode }
		);
		await page.reload();
		await expect(
			page.getByRole('region', { name: 'Today' }).getByRole('heading', { level: 1 })
		).toBeVisible({ timeout: 20_000 });
		await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
		await page.waitForTimeout(50);
		const metrics = await measure(page);
		const failures: string[] = [];
		// Only the documented short/200% fallback may sacrifice the picture title.
		const titleFallback = item.height <= 600 && item.font >= 32;
		if (metrics.docOverflow > 0) failures.push(`document ${metrics.docOverflow}`);
		if (metrics.mainOverflow > 0) failures.push(`main ${metrics.mainOverflow}`);
		if (!metrics.cardInsideRoom) failures.push('card outside room');
		if (metrics.pictureFoot < 0) failures.push(`negative picture foot ${metrics.pictureFoot}`);
		if (metrics.cardOverflow > 1 && metrics.maximumCardScroll === 0)
			failures.push('card overflow unreachable');
		if (metrics.maximumCardScroll > 0 && !['auto', 'scroll'].includes(metrics.cardOverflowStyle))
			failures.push('card scroll is clipped');
		if (!metrics.startInside) failures.push('Start outside main/card');
		if (!metrics.noOverlap) failures.push('actions overlap week');
		if (metrics.weekDisplay !== 'contents' && metrics.weekClientHeight <= 0)
			failures.push('week has no readable scrollport');
		if (metrics.weekOverflow <= 1 && metrics.maximumWeekScroll > 0)
			failures.push('rounded week scroll');
		if (metrics.weekOverflow > 1 && metrics.maximumWeekScroll === 0)
			failures.push('week overflow unreachable');
		if (metrics.maximumWeekScroll > 0 && !['auto', 'scroll'].includes(metrics.weekOverflowStyle))
			failures.push('week scroll is clipped');
		if (!metrics.titleVisible && !titleFallback) failures.push('title occluded');
		for (const notice of metrics.notices) {
			if (notice.client + 1 < notice.line) failures.push(`${notice.name} below one line`);
			if (!notice.firstLineVisible) failures.push(`${notice.name} first line clipped`);
			if (notice.scroll > notice.client + 1 && !['auto', 'scroll'].includes(notice.overflow))
				failures.push(`${notice.name} is clipped`);
		}
		const key = `${item.width}x${item.height}-${item.font}-${item.mode}`;
		results.push({ ...item, metrics, failures, titleFallback });
		if (failures.length) console.log('FAILCASE', key, JSON.stringify({ failures, metrics }));
		if (shots.has(key))
			await page.screenshot({
				path: `${out}/after-${item.width}x${item.height}-${item.font}-${item.mode}.png`
			});
		if ((index + 1) % 16 === 0) console.log(`VERIFIED ${index + 1}/${cases.length}`);
	}
	writeFileSync(`${out}/verify.json`, JSON.stringify(results, null, 2));
	expect(
		results.flatMap((result) =>
			result.failures.map(
				(failure) => `${result.width}x${result.height}/${result.font}/${result.mode}: ${failure}`
			)
		)
	).toEqual([]);

	await page.emulateMedia({ colorScheme: 'dark' });
	await page.setViewportSize({ width: 360, height: 640 });
	await page.evaluate(() => {
		sessionStorage.setItem('home-verify-font', '20');
		sessionStorage.setItem('home-verify-mode', 'tall');
	});
	await page.reload();
	await expect(
		page.getByRole('region', { name: 'Today' }).getByRole('heading', { level: 1 })
	).toBeVisible({ timeout: 20_000 });
	await page.screenshot({ path: `${out}/after-dark-360x640-20-tall.png` });
});

test('captures other-day, Undo, and first-use layouts', async ({ page }) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 360, height: 640 });
	await seedHome(page);
	await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
	await page.getByRole('button', { name: 'Saturday 6 February' }).click();
	await expect(page.getByRole('heading', { name: 'Easy ride', level: 1 })).toBeVisible();
	const swap = page.getByRole('button', { name: 'Swap with today', exact: true });
	await expect(swap).toBeVisible({ timeout: 20_000 });
	await page.screenshot({ path: `${out}/after-other-day-360x640-20.png` });
	await swap.click();
	await expect(page.getByRole('status').filter({ hasText: 'Swapped' })).toBeVisible();
	await page.screenshot({ path: `${out}/after-undo-360x640-20.png` });
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Undone' })).toBeVisible();

	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const names = [...db.objectStoreNames];
		const tx = db.transaction(names, 'readwrite');
		for (const name of names) tx.objectStore(name).clear();
		await new Promise((resolve) => (tx.oncomplete = resolve));
		db.close();
	});
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Your first ride', level: 1 })).toBeVisible();
	await page.screenshot({ path: `${out}/after-first-use-360x640-20.png` });
	console.log('FIRST_USE', JSON.stringify(await measure(page)));
});

test('exercises other-day actions with the extreme reload notice', async ({ page }) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 360, height: 480 });
	await seedHome(page);
	await installReloadProbe(page);
	await page.evaluate(() => {
		sessionStorage.setItem('home-verify-font', '32');
		sessionStorage.setItem('home-verify-mode', 'tall');
	});
	await page.reload();
	await expect(
		page.getByRole('region', { name: 'Today' }).getByRole('heading', { level: 1 })
	).toBeVisible({ timeout: 20_000 });
	await page.getByRole('button', { name: 'Saturday 6 February' }).click();
	await expect(page.getByRole('heading', { name: 'Easy ride', level: 1 })).toBeVisible();
	const swap = page.getByRole('button', { name: 'Swap with today', exact: true });
	await expect(swap).toBeVisible({ timeout: 20_000 });
	await swap.click();
	await expect(page.getByRole('status').filter({ hasText: 'Swapped' })).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Undone' })).toBeVisible();
	const metrics = await measure(page);
	expect(metrics.docOverflow).toBe(0);
	expect(metrics.mainOverflow).toBe(0);
	expect(metrics.cardInsideRoom).toBe(true);
	expect(metrics.pictureFoot).toBeGreaterThanOrEqual(0);
	await page.screenshot({ path: `${out}/after-extreme-undo-360x480-32-tall.png` });
});
