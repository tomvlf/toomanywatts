// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';

/**
 * Browser tests for the Coach "Pull the road" page, per
 * proposals/coach-pull-the-road/README.md section 10, against the seeded season of
 * e2e/fixtures/coach-season.ts (17-week gran-fondo plan, clock at 2027-02-04 12:00 UTC,
 * the Thursday of week 7 with a hard ride planned).
 *
 * Run with the app's own port and output folder:
 *   E2E_PORT=5183 npx playwright test e2e/coach-road.spec.ts --output=test-results-road --reporter=line
 */

test.use({ timezoneId: 'UTC' });

const SIZES = [
	{ width: 390, height: 844 },
	{ width: 360, height: 640 },
	{ width: 1392, height: 850 }
] as const;

/** Seed the season and wait until the road's heading is on screen. */
async function seed(page: Page): Promise<void> {
	await installCoachClock(page);
	await seedCoachSeason(page);
	await expect(page.getByRole('heading', { name: 'Gran fondo' })).toBeVisible({ timeout: 20_000 });
}

const pull = (page: Page) => page.locator('.pull');
const hereStop = (page: Page) => page.locator('button.stop.here');
const backPill = (page: Page) => page.locator('button.pill.back');
const todayRegion = (page: Page) => page.getByRole('region', { name: 'Today' });
const sidePanel = (page: Page) =>
	page.getByRole('complementary', { name: 'The week under the bike' });

/** The here stop's aria-label, read without auto-waiting (null while it does not exist). */
const hereLabel = (page: Page) =>
	page.evaluate(
		() => document.querySelector('button.stop.here')?.getAttribute('aria-label') ?? null
	);

/** The bike stands at today: week 7 of the seeded season, pill hidden. */
async function expectAtToday(page: Page): Promise<void> {
	await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 7, this week/, {
		timeout: 10_000
	});
	await expect(backPill(page)).toBeHidden();
}

/** Bring the bike to today, if the opening ride has not already, and wait until it stands still. */
async function backToToday(page: Page): Promise<void> {
	await expect
		.poll(
			async () => {
				if (await backPill(page).isVisible()) return 'away';
				const label = await hereLabel(page);
				return label?.startsWith('Week 7') ? 'today' : 'wait';
			},
			{ timeout: 20_000 }
		)
		.not.toBe('wait');
	if (await backPill(page).isVisible()) await backPill(page).click();
	await expectAtToday(page);
	// Wait until the road stands still: the opening ride redraws the stops every
	// frame and a smooth scroll moves them, so the scroll position and the week
	// under the bike must be unchanged across four samples (~1 s). The ride's
	// last ~650 ms already show "Week 7", so a shorter wait can pass mid-ride.
	let lastTop = -1;
	let lastHere: string | null = null;
	let stable = 0;
	await expect
		.poll(
			async () => {
				const top = await page.evaluate(() =>
					Math.round((document.querySelector('.pull') as HTMLElement).scrollTop)
				);
				const here = await hereLabel(page);
				stable = top === lastTop && here === lastHere && here !== null ? stable + 1 : 0;
				lastTop = top;
				lastHere = here;
				return stable;
			},
			{ timeout: 15_000, intervals: [250] }
		)
		.toBeGreaterThanOrEqual(4);
}

/** A real touch swipe on .pull over CDP: dy < 0 pulls the road up (looks back). */
async function touchSwipe(page: Page, dy: number): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	const box = await pull(page).boundingBox();
	if (!box) throw new Error('.pull has no box');
	const x = box.x + box.width / 2;
	const y0 = box.y + box.height * 0.6;
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
	for (let i = 1; i <= 10; i++) {
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x, y: y0 + (dy * i) / 10 }]
		});
		await page.waitForTimeout(16);
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}

/** A mouse drag on a point of .pull that is not a button; dy < 0 drags up (looks back). */
async function mouseDrag(page: Page, dy: number): Promise<void> {
	const point = await page.evaluate(() => {
		const el = document.querySelector('.pull') as HTMLElement;
		const r = el.getBoundingClientRect();
		for (let fy = 0.25; fy < 0.7; fy += 0.05) {
			for (let fx = 0.2; fx < 0.9; fx += 0.1) {
				const x = r.x + r.width * fx;
				const y = r.y + r.height * fy;
				const target = document.elementFromPoint(x, y) as HTMLElement | null;
				if (target && !target.closest('button')) return { x, y };
			}
		}
		return null;
	});
	if (!point) throw new Error('no draggable point on .pull');
	await page.mouse.move(point.x, point.y);
	await page.mouse.down();
	for (let i = 1; i <= 10; i++) {
		await page.mouse.move(point.x, point.y + (dy * i) / 10);
		await page.waitForTimeout(16);
	}
	await page.mouse.up();
}

/** The week number of the first visible week stop that is not under the bike; the stops fade in. */
async function pickStopWeek(page: Page): Promise<number> {
	const stops = page.locator('button.stop');
	let week = 0;
	await expect(async () => {
		for (const stop of await stops.all()) {
			const label = (await stop.getAttribute('aria-label')) ?? '';
			const opacity = await stop.evaluate((el) => Number(getComputedStyle(el).opacity));
			const match = /^Week (\d+),/.exec(label);
			if (match && (await stop.getAttribute('aria-current')) === null && opacity > 0.5) {
				week = Number(match[1]);
				return;
			}
		}
		throw new Error('no tappable week stop on the road');
	}).toPass({ timeout: 5000 });
	return week;
}

/** Open the week popup for the week under the bike (narrow), via its stop. */
async function openWeekPopup(page: Page): Promise<void> {
	await hereStop(page).click();
	await expect(page.locator('dialog[open]')).toHaveCount(1);
}

/** Open the Your plan sheet from the keyboard; a real click has its own test. */
async function openPlanSheet(page: Page): Promise<void> {
	await page.getByRole('button', { name: 'Your plan' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('dialog[open]')).toHaveCount(1);
}

test.describe('on screen without scrolling', () => {
	for (const size of SIZES) {
		test(`road and Today card at ${size.width}x${size.height}`, async ({ page }) => {
			await page.setViewportSize(size);
			await seed(page);

			const road = pull(page);
			await expect(road).toBeVisible();
			await expect(road).toHaveAttribute(
				'aria-label',
				'Your season as a road. Arrow up looks ahead, arrow down looks back.'
			);
			await expect(road).toHaveAttribute('tabindex', '0');

			const card = todayRegion(page);
			await expect(card).toBeVisible();
			await expect(card.getByRole('heading')).toHaveText('Hard ride');
			await expect(card.getByRole('button', { name: 'Start' })).toBeVisible();

			// Both fully inside the viewport, no page scroll.
			const boxes = await page.evaluate(() => {
				const r = (sel: string) => {
					const b = document.querySelector(sel)!.getBoundingClientRect();
					return { top: b.top, bottom: b.bottom, left: b.left, right: b.right };
				};
				return {
					road: r('.pull'),
					card: r('section[aria-label="Today"]'),
					innerWidth: window.innerWidth,
					innerHeight: window.innerHeight,
					scrollY: window.scrollY
				};
			});
			expect(boxes.scrollY).toBe(0);
			for (const box of [boxes.road, boxes.card]) {
				expect(box.top).toBeGreaterThanOrEqual(0);
				expect(box.left).toBeGreaterThanOrEqual(0);
				expect(box.bottom).toBeLessThanOrEqual(boxes.innerHeight);
				expect(box.right).toBeLessThanOrEqual(boxes.innerWidth);
			}
		});
	}
});

test.describe('after the opening ride the bike stands at today', () => {
	for (const size of [SIZES[0], SIZES[1]]) {
		test(`with the pill hidden at ${size.width}x${size.height}`, async ({ page }) => {
			await page.setViewportSize(size);
			await seed(page);
			// Contract: once the opening ride has run, the bike stands at today and
			// the pill stays hidden until the bike moves half a week or more away.
			await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 7, this week/, {
				timeout: 15_000
			});
			await expect(backPill(page)).toBeHidden();
		});
	}
});

test.describe('the Your plan button', () => {
	for (const size of [SIZES[0], SIZES[2]]) {
		test(`is clickable at ${size.width}x${size.height}`, async ({ page }) => {
			await page.setViewportSize(size);
			await seed(page);
			await backToToday(page);
			// A real click, not the keyboard: nothing may overlap the button.
			await page.getByRole('button', { name: 'Your plan' }).click({ timeout: 8000 });
			await expect(page.locator('dialog[open]')).toHaveCount(1);
			await expect(page.locator('dialog[open] h2').first()).toHaveText('Your plan');
		});
	}
});

test('icons stand in the middle of their round buttons', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await seed(page);
	await backToToday(page);

	/** How far the icon is from the middle of its button, in pixels. */
	const offCentre = (button: Locator) =>
		button.evaluate((element) => {
			const outer = element.getBoundingClientRect();
			const inner = element.querySelector('svg')!.getBoundingClientRect();
			return Math.max(
				Math.abs(outer.x + outer.width / 2 - inner.x - inner.width / 2),
				Math.abs(outer.y + outer.height / 2 - inner.y - inner.height / 2)
			);
		});

	expect(await offCentre(page.getByRole('button', { name: 'Your plan' }))).toBeLessThan(0.6);
	await openWeekPopup(page);
	const rounds = page.locator('dialog[open] button.round');
	expect(await rounds.count()).toBeGreaterThan(1);
	for (const round of await rounds.all()) expect(await offCentre(round)).toBeLessThan(0.6);
});

test.describe('touch pull', () => {
	test.use({ hasTouch: true });

	test('a real touch swipe lands on a week', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);

		await touchSwipe(page, -200);

		// The week under the bike changed and the pill offers the way back.
		await expect(backPill(page)).toBeVisible();
		await expect.poll(async () => hereLabel(page), { timeout: 10_000 }).toMatch(/^Week \d+, /);
		const label = await hereLabel(page);
		expect(label).not.toMatch(/^Week 7,/);
		// It settled on a week stop, not between weeks.
		await page.waitForTimeout(1500);
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week \d+, /);
	});
});

/** One finger from a point, over CDP: `dy` > 0 goes down. */
async function finger(page: Page, from: { x: number; y: number }, dy: number, lift = true) {
	const cdp = await page.context().newCDPSession(page);
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
		cdp.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: y === undefined ? [] : [{ x: from.x, y }]
		});
	await send('touchStart', from.y);
	for (let i = 1; i <= 10; i++) {
		await send('touchMove', from.y + (dy * i) / 10);
		await page.waitForTimeout(16);
	}
	if (lift) await send('touchEnd');
	return () => send('touchEnd');
}

test.describe("the card's week button", () => {
	const weekButton = (page: Page) => todayRegion(page).getByRole('button').last();

	test('names the week under the bike and opens it', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);
		await expect(weekButton(page)).toHaveText('Your week');
		await weekButton(page).click();
		await expect(page.getByRole('dialog', { name: 'Week 7' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.locator('dialog[open]')).toHaveCount(0);
		await expect(weekButton(page)).toBeFocused();

		await page.locator('.pull').focus();
		await page.keyboard.press('ArrowUp');
		await expect(weekButton(page)).toHaveText(/^\s*Week [68], \d/);
		const name = (await weekButton(page).textContent())!.trim().split(',')[0];
		await weekButton(page).click();
		await expect(page.locator('dialog[open]').getByRole('group', { name })).toBeVisible();
	});

	test('is not on a wide page, where the panel shows the week', async ({ page }) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);
		await expect(sidePanel(page)).toBeVisible();
		await expect(todayRegion(page).getByRole('button', { name: 'Your week' })).toHaveCount(0);
	});
});

test.describe('the week popup under a finger', () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

	test('a swipe up on the card opens it, a short one does not', async ({ page }) => {
		await seed(page);
		await backToToday(page);
		const box = (await todayRegion(page).boundingBox())!;
		const at = { x: box.x + box.width / 2, y: box.y + 60 };
		await finger(page, at, -30);
		await page.waitForTimeout(300);
		await expect(page.locator('dialog[open]')).toHaveCount(0);
		await finger(page, at, -90);
		await expect(page.getByRole('dialog', { name: 'Week 7' })).toBeVisible();
	});

	test('a swipe that scrolls the page along does not open it', async ({ page }) => {
		// So low that the page itself scrolls.
		await page.setViewportSize({ width: 390, height: 420 });
		await seed(page);
		await expectAtToday(page);
		const scrolled = () => page.locator('main').evaluate((el) => el.scrollTop);
		const card = todayRegion(page);
		await expect(card).toBeAttached();
		const box = (await card.boundingBox())!;
		const at = { x: box.x + box.width / 2, y: box.y + 30 };
		await finger(page, at, -90);
		expect(await scrolled()).toBeGreaterThan(20);
		await page.waitForTimeout(300);
		await expect(page.locator('dialog[open]')).toHaveCount(0);
	});

	test('a finger that began on a week and scrolls takes the road over', async ({ page }) => {
		await seed(page);
		await backToToday(page);
		const place = () => pull(page).evaluate((el) => el.scrollTop);
		const start = await place();
		// The road rolls to the next week; halfway a finger on a stop starts to scroll back.
		await pull(page).press('ArrowUp');
		await expect.poll(place, { intervals: [10] }).not.toBe(start);
		await page.evaluate((top) => {
			document
				.querySelector('button.stop.here')!
				.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch' }));
			document.querySelector('.pull')!.scrollTo({ top, behavior: 'instant' });
		}, start);
		await page.waitForTimeout(800);
		expect(Math.abs((await place()) - start)).toBeLessThan(2);
	});

	test('pulled down it closes, a little and it springs back', async ({ page }) => {
		await seed(page);
		await backToToday(page);
		await openWeekPopup(page);
		const popup = page.locator('dialog[open]');
		const top = async () => Math.round((await popup.boundingBox())!.y);
		let rest = -1;
		await expect
			.poll(async () => {
				const before = rest;
				rest = await top();
				return rest === before;
			})
			.toBe(true);
		const at = { x: 150, y: rest + 40 };

		const letGo = await finger(page, at, 80, false);
		expect(await top()).toBeGreaterThan(rest + 40);
		await letGo();
		await expect.poll(top).toBe(rest);

		await finger(page, at, 180);
		await expect(popup).toHaveCount(0);
		await expect(hereStop(page)).toBeFocused();
	});
});

test.describe('keyboard', () => {
	for (const size of [SIZES[0], SIZES[2]]) {
		test(`four quick ArrowUp presses move four weeks ahead at ${size.width}x${size.height}`, async ({
			page
		}) => {
			await page.setViewportSize(size);
			await seed(page);
			await backToToday(page);

			await pull(page).focus();
			for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');

			// Week 7 + 4 weeks = week 11; scroll rounding may cost a fraction of a week.
			await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 1[01], /, {
				timeout: 10_000
			});
			await expect(backPill(page)).toBeVisible();
		});
	}
});

test.describe('mouse drag', () => {
	test('a drag on the road moves it at 390x844', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);

		await mouseDrag(page, -150);

		await expect(backPill(page)).toBeVisible();
		await expect.poll(async () => hereLabel(page), { timeout: 10_000 }).toMatch(/^Week \d+, /);
		expect(await hereLabel(page)).not.toMatch(/^Week 7,/);
	});

	test('a drag on the road turns the side panel at 1392x850', async ({ page }) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);
		await expect(sidePanel(page).getByRole('heading').first()).toHaveText('Your week');

		await mouseDrag(page, -150);

		await expect(backPill(page)).toBeVisible();
		await expect(sidePanel(page).getByRole('heading').first()).toHaveText(/^Week \d+$/, {
			timeout: 10_000
		});
	});
});

test.describe('week stops', () => {
	for (const size of [SIZES[0], SIZES[2]]) {
		test(`tapping a week stop rolls there at ${size.width}x${size.height}`, async ({ page }) => {
			await page.setViewportSize(size);
			await seed(page);
			await backToToday(page);

			const week = await pickStopWeek(page);
			await page.getByRole('button', { name: new RegExp(`^Week ${week},`) }).click();

			// The road rolled to that week.
			await expect(hereStop(page)).toHaveAttribute('aria-label', new RegExp(`^Week ${week}, `), {
				timeout: 10_000
			});
			await expect(backPill(page)).toBeVisible();

			if (size.width < 692) {
				// Narrow: the tap opens the week popup with that week's title.
				const dialog = page.locator('dialog[open]');
				await expect(dialog).toHaveCount(1);
				await expect(dialog.locator('h2').first()).toHaveText(`Week ${week}`);
			} else {
				// Wide: no popup; the side panel shows the week under the bike.
				await expect(page.locator('dialog[open]')).toHaveCount(0);
				await expect(sidePanel(page).getByRole('heading').first()).toHaveText(`Week ${week}`);
			}
		});
	}

	test('a tap while the road comes to rest still goes to that week', async ({ page }) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);
		const week = await pickStopWeek(page);
		// In one task, so the end of this scroll arrives after the tap.
		await page.evaluate((week) => {
			document.querySelector('.pull')!.scrollTop += 500;
			document.querySelector<HTMLElement>(`button.stop[aria-label^="Week ${week},"]`)!.click();
		}, week);
		await expect(sidePanel(page).getByRole('heading').first()).toHaveText(`Week ${week}`);
		await page.waitForTimeout(500);
		await expect(hereStop(page)).toHaveAttribute('aria-label', new RegExp(`^Week ${week}, `));

		// The wheel takes over from a roll: the road does not go back to the week it was rolling to.
		await pull(page).hover({ position: { x: 300, y: 300 } });
		await sidePanel(page).getByRole('button', { name: 'Week after' }).click();
		await pull(page).hover({ position: { x: 300, y: 300 } });
		await page.mouse.wheel(0, 600);
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week [1-5], /);
		await page.waitForTimeout(500);
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week [1-5], /);
	});

	test('turning a week in the popup moves the road', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);

		const week = await pickStopWeek(page);
		await page.getByRole('button', { name: new RegExp(`^Week ${week},`) }).click();
		const dialog = page.locator('dialog[open]');
		await expect(dialog.locator('h2').first()).toHaveText(`Week ${week}`);

		await dialog.getByRole('button', { name: 'Week after' }).click();

		await expect(dialog.locator('h2').first()).toHaveText(`Week ${week + 1}`);
		await expect(hereStop(page)).toHaveAttribute('aria-label', new RegExp(`^Week ${week + 1}, `), {
			timeout: 10_000
		});
	});

	test('turning a week in the side panel moves the road at 1392x850', async ({ page }) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);
		await expect(sidePanel(page).getByRole('heading').first()).toHaveText('Your week');

		await sidePanel(page).getByRole('button', { name: 'Week after' }).click();

		await expect(sidePanel(page).getByRole('heading').first()).toHaveText('Week 8');
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 8, /, { timeout: 10_000 });
	});

	test('a plan recalculated while the road rolls does not take it back to today', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);
		// The road starts rolling, and before it has left today the page reads the plan again.
		await page.evaluate(async () => {
			const { bus } = await import(/* @vite-ignore */ '/src/lib/composition/shared.ts' as string);
			document.querySelector<HTMLButtonElement>('aside [aria-label="Week after"]')!.click();
			bus.emit('PlanReplanned', { id: 'e', planId: 'p', revision: 1, auditId: 'a' });
		});
		await expect(sidePanel(page).getByRole('heading').first()).toHaveText('Week 8');
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 8, /, { timeout: 10_000 });
		// And it stays there once everything stands still.
		await page.waitForTimeout(600);
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 8, /);
	});
});

test.describe('check-in', () => {
	test('soreness 6 changes the note without a recheck, narrow via the week popup', async ({
		page
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);

		await openWeekPopup(page);
		await page.locator('dialog[open]').getByRole('button', { name: 'How do you feel?' }).click();

		const sheet = page
			.locator('dialog[open]')
			.filter({ has: page.getByRole('heading', { name: 'How do you feel?' }) });
		await expect(sheet).toHaveCount(1);
		await sheet
			.getByRole('group', { name: 'How sore are your muscles?' })
			.getByRole('radio', { name: '6 of 7', exact: true })
			.check();
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();

		// The sheet closes on save; no recheck is ever pressed.
		await expect(page.getByRole('heading', { name: 'How do you feel?' })).toBeHidden();
		await expect(todayRegion(page)).toContainText('Soreness 6 of 7: keep today easy.', {
			timeout: 10_000
		});
	});

	test('soreness 6 changes the note without a recheck, wide via the side panel', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1392, height: 850 });
		await seed(page);
		await backToToday(page);

		await sidePanel(page).getByRole('button', { name: 'How do you feel?' }).click();
		const sheet = page
			.locator('dialog[open]')
			.filter({ has: page.getByRole('heading', { name: 'How do you feel?' }) });
		await expect(sheet).toHaveCount(1);
		await sheet
			.getByRole('group', { name: 'How sore are your muscles?' })
			.getByRole('radio', { name: '6 of 7', exact: true })
			.check();
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();

		await expect(page.getByRole('heading', { name: 'How do you feel?' })).toBeHidden();
		await expect(todayRegion(page)).toContainText('Soreness 6 of 7: keep today easy.', {
			timeout: 10_000
		});
	});
});

test('Back to today appears after moving away and returns the bike', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await seed(page);
	await backToToday(page);

	await pull(page).focus();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expect(backPill(page)).toBeVisible();
	expect(await hereLabel(page)).not.toMatch(/^Week 7,/);

	await backPill(page).click();
	await expectAtToday(page);
});

test('Escape closes every sheet and focus returns', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await seed(page);
	await backToToday(page);

	// Your plan sheet.
	const planButton = page.getByRole('button', { name: 'Your plan' });
	await planButton.click();
	let dialog = page.locator('dialog[open]');
	await expect(dialog).toHaveCount(1);
	await expect(dialog.locator('h2').first()).toHaveText('Your plan');
	await expect(dialog.locator('h2').first()).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await expect(planButton).toBeFocused();

	// A sub-sheet stacks on Your plan; Escape closes the top one first.
	await planButton.click();
	await page.getByRole('button', { name: 'Checks', exact: true }).click();
	await expect(page.locator('dialog[open]')).toHaveCount(2);
	dialog = page
		.locator('dialog[open]')
		.filter({ has: page.getByRole('heading', { name: 'Checks' }) });
	await expect(dialog.locator('h2').first()).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'Checks', exact: true })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await expect(planButton).toBeFocused();

	// The check-in sheet, opened from the week popup row.
	await openWeekPopup(page);
	await page.locator('dialog[open]').getByRole('button', { name: 'How do you feel?' }).click();
	await expect(page.locator('dialog[open]')).toHaveCount(2);
	await expect(page.getByRole('heading', { name: 'How do you feel?' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(1);
	await expect(page.getByRole('heading', { name: 'How do you feel?' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'How do you feel?' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test.describe('reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('no opening ride: the bike is at today immediately', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		// No ride animation runs, so the bike must stand at today right away.
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 7, this week/, {
			timeout: 3_000
		});
		await expect(backPill(page)).toBeHidden();
	});

	test('a road that gets taller or shorter keeps its week', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 640 });
		await seed(page);
		await expectAtToday(page);
		for (const height of [844, 640]) {
			await page.setViewportSize({ width: 390, height });
			await page.waitForTimeout(300);
			await expectAtToday(page);
		}
	});

	test('the page works: arrows move the road and the pill returns', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await seed(page);
		await backToToday(page);

		await pull(page).focus();
		await page.keyboard.press('ArrowUp');
		await expect(hereStop(page)).toHaveAttribute('aria-label', /^Week 8, /, { timeout: 10_000 });
		await expect(backPill(page)).toBeVisible();
		await backPill(page).click();
		await expectAtToday(page);
	});
});

test('no sideways overflow at 360x640', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await seed(page);

	const width = () =>
		page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			innerWidth: window.innerWidth
		}));
	const atLoad = await width();
	expect(atLoad.scrollWidth).toBeLessThanOrEqual(atLoad.innerWidth);

	// With a sheet open too (opened from the keyboard: at this size the road can
	// be mid-ride, and the sheet is what may overflow, not the road).
	await openPlanSheet(page);
	const open = await width();
	expect(open.scrollWidth).toBeLessThanOrEqual(open.innerWidth);
	await page.keyboard.press('Escape');
});

test.describe('target sizes', () => {
	for (const size of [SIZES[0], SIZES[2]]) {
		test(`targets are at least 44px at ${size.width}x${size.height}`, async ({ page }) => {
			await page.setViewportSize(size);
			await seed(page);
			await backToToday(page);

			const box = async (locator: ReturnType<Page['locator']>) => {
				const b = await locator.boundingBox();
				if (!b) throw new Error('target has no box');
				return b;
			};
			const expectTarget = async (locator: ReturnType<Page['locator']>, name: string) => {
				const b = await box(locator);
				expect(b.width, `${name} width`).toBeGreaterThanOrEqual(44);
				expect(b.height, `${name} height`).toBeGreaterThanOrEqual(44);
			};

			// The Today card's main button.
			await expectTarget(todayRegion(page).getByRole('button', { name: 'Start' }), 'card button');
			if (size.width < 692)
				await expectTarget(
					todayRegion(page).getByRole('button', { name: 'Your week' }),
					'week button'
				);
			// The Your plan round button.
			await expectTarget(page.getByRole('button', { name: 'Your plan' }), 'Your plan button');
			// Every visible week stop, measured in one pass so a re-render cannot
			// detach a locator mid-loop.
			const stops = await page.evaluate(() =>
				[...document.querySelectorAll('button.stop')].map((b) => {
					const r = b.getBoundingClientRect();
					return {
						width: r.width,
						height: r.height,
						opacity: Number(getComputedStyle(b).opacity),
						label: b.getAttribute('aria-label') ?? ''
					};
				})
			);
			expect(stops.length).toBeGreaterThan(0);
			for (const stop of stops) {
				if (stop.opacity <= 0.05) continue;
				expect(stop.width, `week stop "${stop.label}" width`).toBeGreaterThanOrEqual(44);
				expect(stop.height, `week stop "${stop.label}" height`).toBeGreaterThanOrEqual(44);
			}
			// The sheet close button (sheet opened from the keyboard; the round
			// button's own clickability is a separate test).
			await openPlanSheet(page);
			await expectTarget(page.getByRole('button', { name: 'Close' }), 'sheet close button');
			await page.keyboard.press('Escape');
		});
	}
});

test('the week strip tells a day without a recording from a missed one', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	// The day after the hard ride of 4 February, which was never recorded.
	await installCoachClock(page, '2027-02-05');
	await seedCoachSeason(page);
	const week = sidePanel(page).getByRole('group', { name: /^Week \d+$/ });
	const open = week.getByRole('button', {
		name: 'Thursday 4 February: hard ride, nothing recorded'
	});
	await expect(open).toContainText('?', { timeout: 20_000 });
	await expect(open).toContainText('--');
	await expect(week).not.toContainText('missed');
	await expect(
		week.getByRole('button', { name: /Tuesday 2 February: easy ride, done, 1:00/ })
	).toBeVisible();

	// Week 3 holds the session the athlete said was missed.
	for (let i = 0; i < 4; i++)
		await sidePanel(page).getByRole('button', { name: 'Week before' }).click();
	const missed = week.getByRole('button', { name: /Thursday 7 January: hard ride, missed, \d/ });
	await expect(missed).toBeVisible();
	await expect(missed).not.toContainText('?');
});

test('the season hill shows you on your way, in the land of the goal', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	await seed(page);
	const hill = sidePanel(page).locator('.hill');
	await expect(hill.getByRole('img', { name: 'Your season as a climb' })).toBeVisible();
	// Week 7 of 17: past the start, not yet halfway. The canvas says where you are on it once the land
	// and the picture of you are there, and then it has many colors.
	const land = hill.locator('canvas');
	await expect(land).toHaveAttribute('data-at', /^0\.[34]/, { timeout: 30_000 });
	expect(
		await land.evaluate((canvas: HTMLCanvasElement) => {
			const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
			const colors = new Set<number>();
			for (let i = 0; i < data.length; i += 64)
				colors.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
			return colors.size;
		})
	).toBeGreaterThan(200);
});

test('the land is drawn and follows the road, also after a change of size', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await seed(page);
	const land = page.locator('.pull canvas');
	/** The size of the picture and a few of its pixels, from the sky down to the road. */
	const look = () =>
		land.evaluate((canvas: HTMLCanvasElement) => {
			const { width, height } = canvas;
			const pen = document.createElement('canvas').getContext('2d')!;
			[pen.canvas.width, pen.canvas.height] = [32, 64];
			pen.drawImage(canvas, 0, 0, 32, 64);
			const pixels = [...pen.getImageData(0, 0, 32, 64).data];
			return { width, height, colors: new Set(pixels).size, picture: pixels.join() };
		});
	// An empty canvas has one or two values; a land has many.
	await expect.poll(async () => (await look()).colors).toBeGreaterThan(60);
	const before = await look();
	await pull(page).press('ArrowUp');
	await expect.poll(async () => (await look()).picture).not.toBe(before.picture);
	// Another size makes a new drawing, and that one has to move too.
	await page.setViewportSize({ width: 412, height: 800 });
	await expect.poll(async () => (await look()).width).not.toBe(before.width);
	const turned = await look();
	expect(turned.colors).toBeGreaterThan(60);
	await pull(page).press('ArrowUp');
	await expect.poll(async () => (await look()).picture).not.toBe(turned.picture);
});
