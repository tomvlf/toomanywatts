// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Plan, PlannedSession } from '../src/lib/contexts/coaching/domain/model';
import { SEASON, installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import { finishRide, saveRide } from './ride';

/**
 * Home, "Your rider": proposals/your-rider-in-the-whole-app/README.md, step 1, on the season of
 * e2e/fixtures/coach-season.ts. Its clock says noon.
 */
test.use({ timezoneId: 'UTC' });

type Season = Parameters<typeof seedCoachSeason>[1];

/** The picture with the words on it. */
const today = (page: Page) => page.getByRole('region', { name: 'Today' });
/** The large words. */
const title = (page: Page, name: string) => today(page).getByRole('heading', { level: 1, name });
/** The seven days. */
const week = (page: Page) => page.getByRole('group', { name: 'This week' });
/** One of the seven days, by the start of its date. */
const day = (page: Page, name: string) => week(page).getByRole('button', { name });
/** A button on the page. */
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/**
 * Expect the swap button, naming every button and alert actually present when it is
 * missing, so a CI failure shows what rendered instead of just "element not found".
 */
async function expectSwapButton(page: Page) {
	const swap = button(page, 'Swap with today');
	try {
		await expect(swap).toBeVisible({ timeout: 30_000 });
	} catch (error) {
		const labels = await page.getByRole('button').allTextContents();
		const alerts = await page.locator('[role="alert"]').allTextContents();
		throw new Error(
			`Swap button missing. Buttons: ${JSON.stringify(labels.map((s) => s.trim()).filter(Boolean))}. Alerts: ${JSON.stringify(alerts)}`,
			{ cause: error }
		);
	}
}

/** Seed a season and open Home on `day`, by default the Thursday with a hard ride of 1 h 15. */
async function home(page: Page, date = '2027-02-04', season?: Season) {
	await installCoachClock(page, date);
	await seedCoachSeason(page, season);
	await page.goto('/');
	await expect(today(page).getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
}

/** Install enlarged text, an optional offline reading, and a long route alert on every reload. */
async function installLongNotice(page: Page, font = 20, offline = false) {
	await page.addInitScript(
		({ font, offline }) => {
			if (offline)
				Object.defineProperty(Navigator.prototype, 'onLine', {
					configurable: true,
					get: () => false
				});
			window.addEventListener('DOMContentLoaded', () => {
				document.documentElement.style.fontSize = `${font}px`;
				const install = () => {
					const home = document.querySelector('main > .home');
					if (!home) return false;
					if (!document.querySelector('[data-home-scroll-probe]')) {
						const notice = document.createElement('p');
						notice.dataset.homeScrollProbe = 'true';
						notice.setAttribute('role', 'alert');
						notice.textContent =
							'A long app notice that must remain readable while the rider starts today. '.repeat(
								12
							);
						home.before(notice);
					}
					return true;
				};
				if (install()) return;
				const observer = new MutationObserver(() => {
					if (install()) observer.disconnect();
				});
				observer.observe(document.documentElement, { childList: true, subtree: true });
			});
		},
		{ font, offline }
	);
}

/** A notice keeps its first line visible and scrolls to its end when constrained. */
async function expectNoticeReadable(notice: Locator) {
	if (!(await notice.isVisible())) return;
	const metrics = await notice.evaluate((el) => {
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		let firstLineVisible = true;
		let node: Node | null;
		while ((node = walker.nextNode())) {
			if (!node.textContent?.trim()) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			const line = range.getClientRects()[0];
			const bounds = el.getBoundingClientRect();
			firstLineVisible = !!line && line.top >= bounds.top - 1 && line.bottom <= bounds.bottom + 1;
			break;
		}
		return {
			client: el.clientHeight,
			scroll: el.scrollHeight,
			line: parseFloat(getComputedStyle(el).lineHeight),
			overflow: getComputedStyle(el).overflowY,
			firstLineVisible
		};
	});
	expect(metrics.client).toBeGreaterThanOrEqual(metrics.line);
	expect(metrics.firstLineVisible).toBe(true);
	if (metrics.scroll > metrics.client) {
		expect(['auto', 'scroll']).toContain(metrics.overflow);
		const end = await notice.evaluate((el) => {
			el.scrollTop = el.scrollHeight;
			return { top: el.scrollTop, client: el.clientHeight, scroll: el.scrollHeight };
		});
		expect(end.top + end.client).toBeGreaterThanOrEqual(end.scroll - 1);
		await notice.evaluate((el) => (el.scrollTop = 0));
	}
}

/** The season with one session changed. */
const change = (date: string, patch: Partial<PlannedSession>): Plan => ({
	...SEASON,
	weeks: SEASON.weeks.map((item) => ({
		...item,
		sessions: item.sessions.map((session) =>
			session.date === date ? { ...session, ...patch } : session
		)
	}))
});

test('says what today asks and Start opens that session in the cockpit', async ({ page }) => {
	await home(page);
	await expect(title(page, 'Hard ride')).toBeVisible();
	await expect(today(page)).toContainText('1 h 15, done at 13:15');
	await expect(today(page)).toContainText('Sweet spot 2 × 20 min');
	await expect(today(page).getByRole('link', { name: 'Gran fondo 73 days' })).toHaveAttribute(
		'href',
		'/coach'
	);
	await expect(today(page).getByRole('link', { name: /^Form: \w/ })).toHaveAttribute(
		'href',
		'/time-machine#bottles'
	);
	await expect(page.getByRole('link', { name: /^Last ride Tuesday/ })).toHaveAttribute(
		'href',
		'/activity/recording-2027-02-02'
	);
	await button(page, 'Start').click();
	await expect(page).toHaveURL(/\/player$/);
	const upNext = page.getByRole('button', { name: /Sweet spot 2 × 20 min/ });
	await expect(upNext).toBeVisible({ timeout: 20_000 });
	// The cockpit checks the session against the coach once more before it starts.
	await upNext.click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText("no longer today's recommendation")).toHaveCount(0);
});

test('draws the hills of the real workout, with one name on each', async ({ page }) => {
	await home(page);
	await expect(today(page).locator('.peak')).toHaveText([/^20 min/, /^20 min/]);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	// An easy or long day has nothing to count.
	await expect(today(page).locator('.peak')).toHaveCount(0);
});

test('paints the land of each day, with you in it', async ({ page }) => {
	await home(page);
	const picture = today(page).locator('canvas');
	/** The colors at the top, in the middle and at the foot of the picture. */
	const colors = () =>
		picture.evaluate((canvas: HTMLCanvasElement) => {
			const { width, height } = canvas;
			const ctx = canvas.getContext('2d')!;
			return [0.05, 0.4, 0.6].map((y) =>
				[...ctx.getImageData(Math.round(width * 0.05), Math.round(height * y), 1, 1).data].join(' ')
			);
		});
	await expect(picture).toHaveClass(/there/);
	await expect(today(page).locator('.peak').first()).toBeVisible();
	const hard = await colors();
	expect(new Set(hard).size).toBe(3);
	await day(page, 'Friday 5 February').click();
	await expect(title(page, 'Rest day')).toBeVisible();
	await expect(today(page)).not.toHaveClass(/moving/);
	expect((await colors())[0]).not.toBe(hard[0]);
});

test('Change opens the Library on the effort and length of today', async ({ page }) => {
	await home(page);
	await button(page, 'Change').click();
	await expect(page).toHaveURL(/\/library$/);
	await expect(page.getByRole('slider', { name: 'How long' })).toHaveValue('75');
	await expect(
		page.getByRole('group', { name: 'How hard' }).getByRole('button', { name: 'Hard' })
	).toHaveAttribute('aria-pressed', 'true');
	// Today is a sweet spot ride: the first answer is one of the same kind.
	await expect(
		page.getByRole('region', { name: 'Workouts' }).getByRole('link').first()
	).toHaveAccessibleName(/, Sweet spot, /);
});

test('Back after saving the planned ride returns to Home', async ({ page }) => {
	await home(page);
	// The season's clock stands still; a ride needs seconds.
	await page.evaluate(() => {
		const [day, from] = [Date.now(), performance.now()];
		Date.now = () => day + Math.round(performance.now() - from);
	});
	await button(page, 'Start').click();
	await page.getByRole('button', { name: /Sweet spot 2 × 20 min/ }).click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(2500);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await page.goBack();
	await expect(page).toHaveURL(/\/$/);
	await expect(today(page).getByRole('heading', { level: 1 })).toBeVisible();
});

test('a new day is checked on Home, without a visit to Coach', async ({ page }) => {
	const checkIn = { sleep: 2, fatigue: 2, stress: 2, soreness: 6 };
	// Coach was last open the day before.
	await installCoachClock(page, '2027-02-03');
	await seedCoachSeason(page, {
		rows: {
			'analysis.wellness': [
				{ id: '2027-02-04', at: Date.parse('2027-02-04T08:00:00Z'), ...checkIn }
			]
		}
	});
	await expect(page.getByRole('heading', { name: 'Gran fondo' })).toBeVisible({ timeout: 20_000 });
	await installCoachClock(page, '2027-02-04');
	await page.goto('/');
	await expect(today(page)).toContainText('Soreness 6 of 7: keep today easy.', { timeout: 20_000 });
	await expect(button(page, 'Start')).toBeVisible();
});

test('a session the coach holds back has no Start', async ({ page }) => {
	const rule = { id: 'guardrail-soreness', explanation: 'Soreness 6 of 7.' };
	await home(page, '2027-02-04', {
		plan: change('2027-02-04', { status: 'withheld', appliedRules: [rule] })
	});
	await expect(title(page, 'Not today')).toBeVisible();
	await expect(today(page)).toContainText('You reported high soreness: keep today easy.');
	await expect(button(page, 'Ride easy')).toBeVisible();
	await expect(button(page, 'Why')).toBeVisible();
	await expect(button(page, 'Start')).toHaveCount(0);
	await expect(day(page, 'Thursday 4 February, today')).toHaveAccessibleName(/held back, \d/);
});

test('another day trades places with today, and Undo takes it back', async ({ page }) => {
	test.setTimeout(60_000);
	await home(page);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	await expect(today(page)).toContainText('Saturday, 1 h 20');
	// Only a day that the coach's rules let trade places offers it; Sunday does not.
	// The swap check reads the plan and activities from IndexedDB and runs the coaching
	// domain logic; on a cold CI runner this can take longer than the default timeout.
	await expectSwapButton(page);
	await button(page, 'Swap with today').click();

	await expect(page.getByRole('status').filter({ hasText: 'Swapped' })).toBeVisible();
	await expect(title(page, 'Easy ride')).toBeVisible();
	await expect(today(page)).toContainText('done at 13:20');
	await expect(day(page, 'Saturday 6 February')).toHaveAccessibleName(/hard ride, 1:15/);

	await button(page, 'Undo').click();
	await expect(page.getByRole('status').filter({ hasText: 'Undone' })).toBeVisible();
	await expect(title(page, 'Hard ride')).toBeVisible();
	await expect(day(page, 'Saturday 6 February')).toHaveAccessibleName(/easy ride, 1:20/);
});

test('Today, the arrow keys and a swipe move the day', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await home(page);
	await day(page, 'Tuesday 2 February').click();
	await expect(today(page)).toContainText('Tuesday, 1 h');
	await expect(button(page, 'See the ride')).toBeVisible();
	await button(page, 'Today').click();
	await expect(title(page, 'Hard ride')).toBeVisible();

	await day(page, 'Thursday 4 February').focus();
	await page.keyboard.press('ArrowRight');
	await expect(title(page, 'Rest day')).toBeVisible();
	await expect(day(page, 'Friday 5 February')).toBeFocused();

	await page.mouse.move(300, 250);
	await page.mouse.down();
	await page.mouse.move(120, 255);
	await page.mouse.up();
	await expect(title(page, 'Easy ride')).toBeVisible();
	// One screen on a usual phone: nothing to scroll sideways.
	expect(await page.locator('.home').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('fits one phone screen without scrolling', async ({ page }) => {
	for (const vp of [
		{ width: 360, height: 640 },
		{ width: 390, height: 844 }
	]) {
		await page.setViewportSize(vp);
		await home(page);
		await page.reload();
		await expect(title(page, 'Hard ride')).toBeVisible();
		// A reload leaves neither the document nor the outer full-bleed scroller overflowing.
		expect(
			await page.evaluate(
				() => document.documentElement.scrollHeight - document.documentElement.clientHeight
			)
		).toBe(0);
		await expect
			.poll(() => page.locator('main').evaluate((el) => el.scrollHeight - el.clientHeight))
			.toBe(0);
		// The page never scrolls vertically: a short window shrinks the picture instead.
		expect(await page.locator('.home').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
		// The main button stands fully inside the room above the tab bar, without scrolling.
		const main = await page.locator('main').boundingBox();
		const start = await button(page, 'Start').boundingBox();
		expect(main).not.toBeNull();
		expect(start).not.toBeNull();
		expect(start!.y).toBeGreaterThanOrEqual(main!.y);
		expect(start!.y + start!.height).toBeLessThanOrEqual(main!.y + main!.height);
		// The week and its days are on the same screen.
		const weekBox = await week(page).boundingBox();
		expect(weekBox!.y + weekBox!.height).toBeLessThanOrEqual(main!.y + main!.height);
	}
});

test('the week ignores rounded pixels but keeps real overflow reachable', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await home(page);
	await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
	const week = page.locator('.week-scroll');
	await expect.poll(() => week.getAttribute('data-overflow')).toBe('clip');
	const rounded = await week.evaluate((el) => {
		el.scrollTop = 1000;
		const top = el.scrollTop;
		el.scrollTop = 0;
		return { top, overflow: getComputedStyle(el).overflowY };
	});
	expect(rounded).toEqual({ top: 0, overflow: 'clip' });

	await page.setViewportSize({ width: 360, height: 480 });
	await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
	await expect.poll(() => week.getAttribute('data-overflow')).toBe('auto');
	const real = await week.evaluate((el) => {
		el.scrollTop = 1000;
		const top = el.scrollTop;
		el.scrollTop = el.scrollHeight;
		const end = { top: el.scrollTop, client: el.clientHeight, scroll: el.scrollHeight };
		el.scrollTop = 0;
		return { top, end, overflow: getComputedStyle(el).overflowY };
	});
	expect(real.top).toBeGreaterThan(1);
	expect(real.overflow).toBe('auto');
	expect(real.end.top + real.end.client).toBeGreaterThanOrEqual(real.end.scroll - 1);
});

test('reload keeps notices and Start usable without an outer scrollbar', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 480 });
	await home(page);
	// Stress the shell on every reload with enlarged text and a notice longer than the screen.
	await installLongNotice(page);
	await page.reload();
	await expect(title(page, 'Hard ride')).toBeVisible({ timeout: 20_000 });

	const main = page.locator('main');
	expect(
		await page.evaluate(
			() => document.documentElement.scrollHeight - document.documentElement.clientHeight
		)
	).toBe(0);
	await expect.poll(() => main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
	const mainBox = await main.boundingBox();
	const startBox = await button(page, 'Start').boundingBox();
	expect(mainBox).not.toBeNull();
	expect(startBox).not.toBeNull();
	expect(startBox!.y).toBeGreaterThanOrEqual(mainBox!.y);
	expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(mainBox!.y + mainBox!.height);

	// A constrained notice scrolls inside itself, but never collapses to a clipped sliver.
	for (const notice of await page.locator('main > p[role="alert"], main > .shell-notices').all())
		await expectNoticeReadable(notice);
});

test('the card stays inside the room at 200% text with a long notice', async ({ page }) => {
	await home(page);
	await installLongNotice(page, 32);
	for (const viewport of [
		{ width: 360, height: 640 },
		{ width: 390, height: 844 }
	]) {
		await page.setViewportSize(viewport);
		await page.reload();
		await expect(title(page, 'Hard ride')).toBeVisible({ timeout: 20_000 });
		const metrics = await page.evaluate(() => {
			const room = document.querySelector('.room') as HTMLElement;
			const card = document.querySelector('.card') as HTMLElement;
			const roomBox = room.getBoundingClientRect();
			const cardBox = card.getBoundingClientRect();
			const titleBox = (document.querySelector('.home h1') as HTMLElement).getBoundingClientRect();
			return {
				foot:
					room.clientHeight - card.offsetHeight - (parseFloat(getComputedStyle(card).bottom) || 0),
				top: cardBox.top - roomBox.top,
				bottom: cardBox.bottom - roomBox.bottom,
				titleBottom: titleBox.bottom - roomBox.top
			};
		});
		expect(metrics.foot).toBeGreaterThan(0);
		expect(metrics.top).toBeGreaterThanOrEqual(-1);
		expect(metrics.bottom).toBeLessThanOrEqual(1);
		expect(metrics.titleBottom).toBeGreaterThan(0);
		expect(metrics.titleBottom).toBeLessThanOrEqual(metrics.top + 1);
	}
});

test('real offline and background notices stay readable and dismissible', async ({ page }) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 360, height: 640 });
	await home(page);
	await installLongNotice(page, 20, true);
	await page.reload();
	await expect(title(page, 'Hard ride')).toBeVisible({ timeout: 20_000 });
	await page.evaluate(async () => {
		const path = '/src/lib/composition.ts';
		const { bus } = (await import(path)) as {
			bus: { emit(name: string, payload: unknown): void };
		};
		bus.emit('BackgroundTaskFailed', {
			message: 'A background result needs attention but the saved change is kept. '.repeat(6)
		});
	});
	const failure = page.getByRole('alert').filter({ hasText: 'Background work failed.' });
	await expect(failure).toBeVisible();
	await expectNoticeReadable(page.locator('main > .shell-notices'));
	for (const alert of await page.locator('main > p[role="alert"]').all())
		await expectNoticeReadable(alert);
	await expect
		.poll(() => page.locator('main').evaluate((el) => el.scrollHeight - el.clientHeight))
		.toBe(0);
	const mainBox = await page.locator('main').boundingBox();
	const cardBox = await page.locator('.card').boundingBox();
	const startBox = await button(page, 'Start').boundingBox();
	expect(mainBox).not.toBeNull();
	expect(cardBox).not.toBeNull();
	expect(startBox).not.toBeNull();
	expect(startBox!.y).toBeGreaterThanOrEqual(mainBox!.y);
	expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(mainBox!.y + mainBox!.height);
	expect(startBox!.y).toBeGreaterThanOrEqual(cardBox!.y);
	expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height);

	await button(page, 'Dismiss').click();
	await expect(failure).toHaveCount(0);
	const offline = page.locator('.net').getByText('Offline', { exact: true });
	await expect(offline).toBeVisible();
	// Client navigation keeps the same live offline region mounted inside the persistent wrapper.
	await page.getByRole('link', { name: 'Coach', exact: true }).click();
	await expect(page).toHaveURL(/\/coach$/);
	await expect(offline).toBeVisible();
	await page.getByRole('link', { name: 'Home', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(offline).toBeVisible();
});

test('a wide panel scrolls to both ends when a long notice constrains it', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	await home(page);
	await installLongNotice(page, 20);
	await page.reload();
	await expect(title(page, 'Hard ride')).toBeVisible({ timeout: 20_000 });
	const card = page.locator('.card');
	await expect
		.poll(() => card.evaluate((el) => el.scrollHeight - el.clientHeight))
		.toBeGreaterThan(1);
	const start = await card.evaluate((el) => {
		el.scrollTop = 0;
		const cardBox = el.getBoundingClientRect();
		const head = document.querySelector('.head') as HTMLElement;
		return head.getBoundingClientRect().top - cardBox.top;
	});
	expect(start).toBeGreaterThanOrEqual(-1);
	const end = await card.evaluate((el) => {
		el.scrollTop = el.scrollHeight;
		const cardBox = el.getBoundingClientRect();
		const rows = [...document.querySelectorAll('.rows a')];
		const last = rows.at(-1) as HTMLElement;
		const box = last.getBoundingClientRect();
		return { top: box.top - cardBox.top, bottom: box.bottom - cardBox.bottom };
	});
	expect(end.top).toBeGreaterThanOrEqual(-1);
	expect(end.bottom).toBeLessThanOrEqual(1);
	await button(page, 'Start').scrollIntoViewIfNeeded();
	const cardBox = await card.boundingBox();
	const startBox = await button(page, 'Start').boundingBox();
	expect(cardBox).not.toBeNull();
	expect(startBox).not.toBeNull();
	expect(startBox!.y).toBeGreaterThanOrEqual(cardBox!.y);
	expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height);
});

test('a constrained phone keeps other-day actions and Undo reachable', async ({ page }) => {
	test.setTimeout(60_000);
	await page.setViewportSize({ width: 360, height: 640 });
	await home(page);
	await page.evaluate(() => (document.documentElement.style.fontSize = '20px'));
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	await expectSwapButton(page);
	const expectReachable = async (name: string) => {
		const target = button(page, name);
		await expect(target).toBeVisible();
		const box = await target.boundingBox();
		const mainBox = await page.locator('main').boundingBox();
		const cardBox = await page.locator('.card').boundingBox();
		expect(box).not.toBeNull();
		expect(mainBox).not.toBeNull();
		expect(cardBox).not.toBeNull();
		expect(box!.y).toBeGreaterThanOrEqual(mainBox!.y);
		expect(box!.y + box!.height).toBeLessThanOrEqual(mainBox!.y + mainBox!.height);
		expect(box!.y).toBeGreaterThanOrEqual(cardBox!.y);
		expect(box!.y + box!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height);
	};
	const weekBox = await page.locator('.week-scroll').boundingBox();
	const actionsBox = await page.locator('.act').boundingBox();
	expect(weekBox).not.toBeNull();
	expect(actionsBox).not.toBeNull();
	// The action footer has its own flow space; it never paints over the scrollable week.
	expect(weekBox!.y + weekBox!.height).toBeLessThanOrEqual(actionsBox!.y + 1);
	await expectReachable('Swap with today');
	await expectReachable('Today');
	await button(page, 'Swap with today').click();
	await expect(page.getByRole('status').filter({ hasText: 'Swapped' })).toBeVisible();
	const changedBox = await page.locator('.changed').boundingBox();
	const swappedActionsBox = await page.locator('.act').boundingBox();
	expect(changedBox).not.toBeNull();
	expect(swappedActionsBox).not.toBeNull();
	expect(swappedActionsBox!.y + swappedActionsBox!.height).toBeLessThanOrEqual(changedBox!.y + 1);
	await expectReachable('Undo');
	await button(page, 'Undo').click();
	await expect(page.getByRole('status').filter({ hasText: 'Undone' })).toBeVisible();
});

test('a past day without a recording asks, and never says missed', async ({ page }) => {
	await home(page, '2027-02-05');
	const open = day(page, 'Thursday 4 February');
	await expect(open).toHaveAccessibleName('Thursday 4 February: hard ride, nothing recorded');
	await expect(open).toContainText('?');
	await expect(page.locator('main')).not.toContainText(/missed/i);

	await open.click();
	await expect(today(page)).toContainText('Yesterday, nothing recorded');
	// A goal plan never marks a session missed, so it does not offer to.
	await expect(button(page, 'I missed it')).toHaveCount(0);
	await button(page, 'Import the ride').click();
	await expect(page).toHaveURL(/\/settings#import$/);
});

test('a free day offers the calendar on that day', async ({ page }) => {
	await home(page);
	await day(page, 'Friday 5 February').click();
	await expect(title(page, 'Rest day')).toBeVisible();
	await button(page, 'Add a workout').click();
	await expect(page).toHaveURL(/\/calendar\?day=2027-02-05/);
});

test('a plan that can mark a session missed opens the coach where that is said', async ({
	page
}) => {
	const legacy = { ...SEASON, planningMode: undefined, goalTemplateId: undefined } as Plan;
	await home(page, '2027-02-05', { plan: legacy });
	await day(page, 'Thursday 4 February').click();
	await button(page, 'I missed it').click();
	await expect(page).toHaveURL(/\/coach$/);
	await expect(page.getByRole('dialog', { name: 'Missed sessions' })).toBeVisible({
		timeout: 20_000
	});
});

test('an unreadable plan says so and is never a free day', async ({ page }) => {
	await installCoachClock(page);
	await seedCoachSeason(page, { plan: { ...SEASON, timeZone: 'Nowhere/Land' } });
	await page.goto('/');
	await expect(page.getByRole('alert').filter({ hasText: "Couldn't read your plan." })).toBeVisible(
		{ timeout: 20_000 }
	);
	await expect(page.locator('main')).not.toContainText(/Free day|Your first ride|Make a plan/);
	await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeAttached();
	// The row that does not need the plan still works.
	await expect(page.getByRole('link', { name: /^Last ride/ })).toBeVisible();
});

test('asks nothing of another site', async ({ page }) => {
	const outside: string[] = [];
	page.on('request', (request) => {
		const { protocol, hostname } = new URL(request.url());
		if (/^(http|ws)/.test(protocol) && hostname !== 'localhost') outside.push(request.url());
	});
	await home(page);
	await day(page, 'Saturday 6 February').click();
	await expect(title(page, 'Easy ride')).toBeVisible();
	expect(outside).toEqual([]);
});

test('Start opens the cockpit on a run', async ({ page }) => {
	await installCoachClock(page, '2027-02-04');
	await page.goto('/');
	await expect(title(page, 'Your first ride')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Goal Make a plan' })).toHaveAttribute(
		'href',
		'/coach'
	);
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		tx.objectStore('analysis.recordings').put({
			id: 'run',
			sport: 'run',
			recordedAt: Date.UTC(2027, 1, 3, 7),
			durationMinutes: 45
		});
		await new Promise((resolve) => (tx.oncomplete = resolve));
		db.close();
	});
	await page.reload();
	await expect(title(page, 'Free day')).toBeVisible();
	await button(page, 'Start').click();
	await expect(page.getByRole('radio', { name: 'Run' })).toBeChecked();
});
