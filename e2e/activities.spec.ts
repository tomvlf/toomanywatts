// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Seed saved recording summaries after the app opened tmw; no samples are needed. */
async function seedRecordings(page: Page, rows: readonly Record<string, unknown>[]) {
	await page.evaluate(async (seed) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			for (const row of seed) tx.objectStore('analysis.recordings').put(row);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rows);
}

/** Local noon of a calendar day, so the browser's time zone cannot move it. */
const noon = (day: string) => `new Date('${day}T12:00:00').getTime()`;

test('list, week, month and year views with keyboard day selection', async ({ page }) => {
	test.setTimeout(60000);
	const metric = (name: string) =>
		page.getByRole('group', { name: 'Heatmap metric' }).getByRole('button', { name });
	const view = (name: string) =>
		page.getByRole('group', { name: 'Activities view' }).getByRole('button', { name });
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const times = await page.evaluate(
		`[${noon('2026-03-02')}, ${noon('2026-03-04')}, ${noon('2026-03-04')}, ${noon('2026-03-05')}]`
	);
	const [mon, wed, wedLater, thu] = times as number[];
	await seedRecordings(page, [
		{ id: 'r1', sport: 'ride', recordedAt: mon, durationMinutes: 60, tss: 40 },
		{ id: 'r2', sport: 'ride', recordedAt: wed, durationMinutes: 90, tss: 120 },
		{ id: 'r3', sport: 'run', recordedAt: wedLater + 3_600_000, durationMinutes: 30, tss: null },
		{ id: 'sim', sport: 'ride', recordedAt: thu, durationMinutes: 20, tss: 15, simulated: true }
	]);
	await page.reload();

	// List: every activity, sortable, linking to its detail page; simulated is labelled.
	await expect(page.getByRole('heading', { name: 'All activities, newest first' })).toBeVisible();
	await expect(page.locator('tbody tr')).toHaveCount(4);
	await expect(page.locator('tbody tr').first()).toContainText('Simulated');
	await expect(page.getByText('1 without load.')).toBeVisible();
	await expect(page.getByText('1 simulated, not counted.')).toBeVisible();
	await expect(page.getByRole('definition')).toHaveCount(0);

	// Week: Wednesday holds two activities, one without load; the day sum is partial and says so.
	await page.goto('/activities?view=week&day=2026-03-04&metric=load');
	await expect(page.getByRole('heading', { name: /^Week 10/ })).toBeVisible();
	const wednesday = page.locator('[data-day="2026-03-04"]');
	await expect(wednesday).toHaveAttribute('data-level', '3');
	await expect(wednesday).toHaveAccessibleName(
		/2 activities, time 2:00, load 120 \(1 without load\)/
	);
	await expect(page.locator('[data-day="2026-03-03"]')).toHaveAttribute('data-level', '0');

	// Time metric and keyboard: Right arrow selects Thursday, which only has a simulation.
	await metric('Time').click();
	await expect(wednesday).toHaveAttribute('data-level', '4');
	await wednesday.focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.locator('[data-day="2026-03-05"]')).toBeFocused();
	await expect(page.locator('[data-day="2026-03-05"]')).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL(/day=2026-03-05/);

	// Month: the March grid and a working "Next month".
	await view('Month').click();
	await expect(page.getByRole('heading', { name: /March 2026/ })).toBeVisible();
	await expect(page.locator('[data-day="2026-03-02"]')).toHaveAttribute('data-level', '3');
	await page.getByRole('button', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { name: /April 2026/ })).toBeVisible();
	await expect(page.getByText('No activities in this period.')).toBeVisible();

	// Year: 365 day cells, unmeasured load shows as its own level, month table links back.
	await view('Year').click();
	await metric('Load').click();
	await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
	await expect(page.locator('.grid [data-day]')).toHaveCount(365);
	await expect(page.locator('[data-day="2026-03-02"]')).toHaveAttribute('data-level', '1');
	const months = page.getByRole('region', { name: 'Totals per month' });
	await expect(months.getByRole('row', { name: /March/ })).toContainText('3');
	await months.getByRole('button', { name: 'March' }).click();
	await expect(page.getByRole('heading', { name: /March 2026/ })).toBeVisible();

	// Sport filter lives in the drawer and shows as a removable chip.
	await page.getByRole('button', { name: 'Customize' }).click();
	await page.getByRole('dialog').getByLabel('Sport').selectOption('run');
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: 'Sport: Run ×' })).toBeVisible();
	await metric('Load').click();
	await expect(page.locator('[data-day="2026-03-04"]')).toHaveAttribute('data-level', 'unknown');
	await expect(page.locator('[data-day="2026-03-02"]')).toHaveAttribute('data-level', '0');

	// The 360 px layout never scrolls the page sideways; wide grids scroll inside their region.
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
	await page.screenshot({ path: 'test-results/activities-month-360.png', fullPage: true });
});

test('activities without load say why and link to the Settings thresholds', async ({ page }) => {
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const marker = { version: 1, analyzedAt: 0, thresholdSource: 'none', thresholdEntryIds: [] };
	const performance = { tss: null, loadMethod: 'none' };
	await seedRecordings(page, [
		{
			id: 'old',
			sport: 'ride',
			recordedAt: Date.parse('2024-05-01T09:00:00Z'),
			durationMinutes: 60,
			tss: null,
			performance,
			analysis: marker
		},
		{
			id: 'gps',
			sport: 'ride',
			recordedAt: Date.parse('2024-05-02T09:00:00Z'),
			durationMinutes: 45,
			tss: null,
			analysis: marker
		}
	]);
	await page.reload();
	await expect(page.getByText('2 without load.')).toBeVisible();
	await expect(page.getByText(/1 with no FTP or threshold on their date/)).toBeVisible();
	await expect(
		page.getByText('1 with no recorded samples, such as a GPS-only file.')
	).toBeVisible();
	await page.getByRole('link', { name: 'add an earlier threshold on Athlete' }).click();
	await expect(page).toHaveURL(/\/athlete$/);
	await expect(page.getByRole('heading', { name: 'Training thresholds' })).toBeVisible();
});

test('the year heatmap fits the width from phone to desktop, with nearest-day taps and day steps', async ({
	page
}) => {
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const day = (await page.evaluate(`${noon('2026-03-05')}`)) as number;
	await seedRecordings(page, [
		{ id: 'r1', sport: 'ride', recordedAt: day, durationMinutes: 60, tss: 40 }
	]);
	for (const width of [320, 390, 1440]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/activities?view=year&day=2026-03-05');
		const region = page.getByRole('region', { name: '2026 activity heatmap' });
		await expect(region.locator('[data-day]')).toHaveCount(365);
		// No scrollbar: neither the page nor the heatmap scrolls sideways, and cells stay square.
		const fit = await region.evaluate((element) => {
			const cell = element.querySelector('[data-day]')!.getBoundingClientRect();
			return {
				inside: element.scrollWidth - element.clientWidth,
				page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
				square: Math.abs(cell.width - cell.height)
			};
		});
		expect(fit.inside, `heatmap at ${width} px`).toBeLessThanOrEqual(0);
		expect(fit.page, `page at ${width} px`).toBeLessThanOrEqual(0);
		expect(fit.square).toBeLessThan(1);
	}

	// On a phone, a tap between cells picks the nearest day.
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto('/activities?view=year&day=2026-03-05');
	const cell = page.locator('[data-day="2026-06-10"]');
	const box = (await cell.boundingBox())!;
	const gap = await page.evaluate(() => {
		const a = document.querySelector('[data-day="2026-06-10"]')!.getBoundingClientRect();
		const b = document.querySelector('[data-day="2026-06-11"]')!.getBoundingClientRect();
		return b.top - a.bottom;
	});
	await page.mouse.click(box.x + box.width / 2, box.y + box.height + Math.max(0.2, gap / 3));
	await expect(cell).toHaveAttribute('aria-pressed', 'true');

	// Previous and next day are 48 px targets that move the selection.
	const next = page.getByRole('button', { name: 'Next day' });
	expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(48);
	await next.click();
	await expect(page.locator('[data-day="2026-06-11"]')).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Previous day' }).click();
	await page.getByRole('button', { name: 'Previous day' }).click();
	await expect(page.locator('[data-day="2026-06-09"]')).toHaveAttribute('aria-pressed', 'true');
	await expect(
		page.getByRole('heading', { level: 2, name: /9 June 2026|June 9, 2026/ })
	).toBeVisible();
});
