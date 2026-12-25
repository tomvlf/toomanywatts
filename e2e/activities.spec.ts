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

test('list, month and year views with keyboard day selection', async ({ page }) => {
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
	await expect(page.getByRole('heading', { name: 'All activities' })).toBeAttached();
	await expect(page.getByRole('status').filter({ hasText: 'activities' })).toHaveText(
		'4 activities'
	);
	await expect(page.locator('tbody tr')).toHaveCount(4);
	await expect(page.locator('tbody tr').first()).toContainText('Simulated');
	await expect(page.getByRole('definition')).toHaveCount(0);

	// The retired week view falls back to the list.
	await page.goto('/activities?view=week&day=2026-03-04');
	await expect(page.getByRole('heading', { name: 'All activities' })).toBeAttached();
	await expect(view('Week')).toHaveCount(0);

	// Year: Wednesday holds two activities, one without load; the day sum is partial and says so.
	await page.goto('/activities?view=year&day=2026-03-04&metric=load');
	await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
	const wednesday = page.locator('[data-day="2026-03-04"]');
	await expect(wednesday).toHaveAttribute('data-level', '3');
	await expect(wednesday).toHaveAccessibleName(
		/2 activities, time 2:00, load 120 \(1 without load\)/
	);
	await expect(page.locator('[data-day="2026-03-03"]')).toHaveAttribute('data-level', '0');

	// Time metric and keyboard: Down arrow selects Thursday, which only has a simulation.
	await metric('Time').click();
	await expect(wednesday).toHaveAttribute('data-level', '4');
	await wednesday.focus();
	await page.keyboard.press('ArrowDown');
	await expect(page.locator('[data-day="2026-03-05"]')).toBeFocused();
	await expect(page.locator('[data-day="2026-03-05"]')).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL(/day=2026-03-05/);

	// Month: the year as month rows; the selected month opens split by kind, simulation left out.
	await view('Month').click();
	await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
	const monthRows = page.getByRole('region', { name: 'Months of 2026' });
	const march = monthRows.getByRole('row', { name: /March/ }).first();
	await expect(march).toContainText('3 activities');
	await expect(march).toContainText('2/31');
	const byKind = monthRows.getByRole('button', { name: 'March by kind' });
	await expect(byKind).toHaveAttribute('aria-expanded', 'true');
	const kinds = monthRows.getByRole('table', { name: /March by kind/ });
	await expect(kinds.getByRole('row', { name: /^Ride/ })).toContainText('2');
	await expect(kinds.getByRole('row', { name: /^Run/ })).toContainText('1');
	await byKind.click();
	await expect(kinds).toHaveCount(0);
	await page.getByRole('button', { name: 'Previous year' }).click();
	await expect(page.getByText('No activities in 2025.')).toBeVisible();
	await page.getByRole('button', { name: 'Next year' }).click();

	// The month name opens the list filtered to that month.
	await monthRows.getByRole('button', { name: 'March', exact: true }).click();
	await expect(page.getByRole('button', { name: /^From / })).toBeVisible();
	await expect(page.locator('tbody tr')).toHaveCount(4);

	// Year: 365 day cells, unmeasured load shows as its own level, month table links back.
	await view('Year').click();
	await metric('Load').click();
	await expect(page.getByRole('heading', { name: '2026', exact: true })).toBeVisible();
	await expect(page.locator('.grid [data-day]')).toHaveCount(365);
	await expect(page.locator('[data-day="2026-03-02"]')).toHaveAttribute('data-level', '1');
	const months = page.getByRole('region', { name: 'Totals per month' });
	await expect(months.getByRole('row', { name: /March/ })).toContainText('3');
	await months.getByRole('button', { name: 'March' }).click();
	await expect(page.getByRole('region', { name: 'Months of 2026' })).toBeVisible();
	await view('Year').click();

	// Sport filter lives in the drawer and shows as a removable chip.
	await page.getByRole('button', { name: 'Customize' }).click();
	const sheet = page.getByRole('dialog', { name: 'Customize activities' });
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toBeHidden();
	await page.getByRole('button', { name: 'Customize' }).click();
	await sheet.getByLabel('Sport').selectOption('run');
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: /^Sport: Run/ })).toBeVisible();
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

test('the list searches, filters, picks columns and totals what it shows', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const [may16, may21] = (await page.evaluate(
		`[${noon('2026-05-16')}, ${noon('2026-05-21')}]`
	)) as number[];
	const summary = (distanceM: number, elevationGainM: number | null, movingSeconds: number) => ({
		distanceM,
		elevationGainM,
		movingSeconds,
		avgSpeedKmh: (distanceM / movingSeconds) * 3.6,
		avgHr: 140,
		avgPower: null,
		workKj: null,
		source: 'track'
	});
	await seedRecordings(page, [
		{
			id: 'long',
			name: 'Toertje van West-Vlaanderen',
			kind: 'gravel',
			sport: 'ride',
			recordedAt: may16,
			durationMinutes: 900,
			tss: 300,
			summary: summary(346_000, 1097, 48_740),
			performance: { tss: 300, loadMethod: 'powerTSS', powerCurve: [{ seconds: 5, value: 666 }] }
		},
		{
			id: 'commute',
			name: 'Commute',
			kind: 'indoor',
			sport: 'ride',
			recordedAt: may21,
			durationMinutes: 20,
			tss: null,
			summary: summary(5_210, null, 1201)
		}
	]);
	await page.reload();

	// Every activity with its title, measured columns, `--` for what was not measured.
	const table = page.getByRole('region', { name: 'Activities' });
	const long = table.getByRole('row', { name: /Toertje/ });
	await expect(long.getByRole('link', { name: 'Toertje van West-Vlaanderen' })).toHaveAttribute(
		'href',
		/\/activity\/long$/
	);
	await expect(long).toContainText('346');
	await expect(long).toContainText('13:32:20');
	await expect(long).toContainText('666');
	await expect(table.getByRole('row', { name: /Commute/ })).toContainText('--');
	// Each title has an icon for its kind of sport, named for assistive technology.
	await expect(long.getByRole('img', { name: 'Gravel ride' })).toBeVisible();
	await expect(table.getByRole('row', { name: /Commute/ }).getByRole('img')).toHaveAccessibleName(
		'Indoor ride'
	);
	// Totals add measured values only and say how many had one.
	const total = table.locator('tfoot');
	await expect(total).toContainText('351');
	await expect(total).toContainText('1 of 2');

	// Sorting by distance, ascending on the second press, exposed through aria-sort.
	const distance = table.getByRole('columnheader', { name: /Distance/ });
	await distance.getByRole('button').click();
	await expect(distance).toHaveAttribute('aria-sort', 'descending');
	await distance.getByRole('button').click();
	await expect(distance).toHaveAttribute('aria-sort', 'ascending');
	await expect(table.locator('tbody tr').first()).toContainText('Commute');

	// Search lives in the Customize drawer, narrows the list and shows as a removable chip.
	await page.getByRole('button', { name: 'Customize', exact: true }).click();
	// Nothing in it is cut off, on a phone or beside a wide page.
	const sheet = page.getByRole('dialog', { name: 'Customize activities' });
	for (const width of [1280, 390, 360]) {
		await page.setViewportSize({ width, height: 740 });
		expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
		const to = (await sheet.getByLabel('To', { exact: true }).boundingBox())!;
		const from = (await sheet.getByLabel('From', { exact: true }).boundingBox())!;
		expect(to.x >= from.x + from.width || to.y >= from.y + from.height).toBe(true);
	}
	await page.getByRole('dialog').getByRole('searchbox', { name: 'Search' }).fill('toertje');
	await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: /^Search: toertje/ })).toBeVisible();
	await expect(table.locator('tbody tr')).toHaveCount(1);
	await expect(page.getByRole('status').filter({ hasText: 'activit' })).toHaveText(
		'1 activity of 2'
	);

	// Drawer: a distance filter that matches nothing says so and clears in one step.
	await page.getByRole('button', { name: 'Customize (1)' }).click();
	const drawer = page.getByRole('dialog');
	await drawer.getByLabel('Min. distance (km)').fill('400');
	await drawer.getByLabel('Min. distance (km)').blur();
	// Hide a column; date and title cannot be hidden.
	await drawer.getByRole('checkbox', { name: 'Best 5-second power per kg' }).uncheck();
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: /^At least 400 km/ })).toBeVisible();
	await expect(page.getByText('No matches.')).toBeVisible();
	await page.getByRole('button', { name: 'Clear all filters' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(2);
	await expect(page.getByRole('columnheader', { name: /per kg/ })).toHaveCount(0);
	await expect(page).toHaveURL(/cols=/);

	// The wide table scrolls inside its region; the 360 px page never scrolls sideways.
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.screenshot({ path: 'test-results/activities-list-1440.png', fullPage: true });
});

test('each kind of ride and run has its own named icon', async ({ page }) => {
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const kinds = [
		['ride', null, 'Ride'],
		['ride', 'road', 'Road ride'],
		['ride', 'mtb', 'Mountain bike ride'],
		['ride', 'gravel', 'Gravel ride'],
		['ride', 'ebike', 'E-bike ride'],
		['ride', 'indoor', 'Indoor ride'],
		['run', null, 'Run'],
		['run', 'trail', 'Trail run'],
		['run', 'indoor', 'Indoor run'],
		['rowing', null, 'rowing']
	] as const;
	await seedRecordings(
		page,
		kinds.map(([sport, kind], index) => ({
			id: `k${index}`,
			sport,
			...(kind && { kind }),
			recordedAt: Date.parse('2026-05-01T08:00:00Z') - index * 86_400_000
		}))
	);
	await page.reload();
	const table = page.getByRole('region', { name: 'Activities', exact: true });
	for (const [, , label] of kinds)
		await expect(table.getByRole('img', { name: label, exact: true })).toHaveCount(1);
	await table.screenshot({ path: 'test-results/activities-kinds.png' });
});

test('activities without load show -- for load, without an explanation note', async ({ page }) => {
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
	await expect(page.locator('tbody tr')).toHaveCount(2);
	await expect(page.getByText(/without load|threshold on their date|recorded samples/)).toHaveCount(
		0
	);
	await expect(page.getByText(/Saved on this device only/)).toHaveCount(0);
	for (const row of await page.locator('tbody tr').all()) await expect(row).toContainText('--');
});

test('the year heatmap fits the width from phone to desktop, with nearest-day taps', async ({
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
});

test('Back from an activity restores the filters, the order and the place in a long list', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto('/activities');
	await expect(page.getByText('No activities yet.')).toBeVisible();
	const start = (await page.evaluate(noon('2025-01-01'))) as number;
	await seedRecordings(
		page,
		Array.from({ length: 260 }, (_, day) => ({
			id: `r${day}`,
			name: day % 26 ? `Loop ${String(day).padStart(3, '0')}` : `Other ${day}`,
			sport: 'ride',
			recordedAt: start + day * 86_400_000,
			durationMinutes: 60,
			tss: 50
		}))
	);
	await page.reload();
	const rows = page.getByRole('region', { name: 'Activities' }).locator('tbody tr');
	const title = page.getByRole('columnheader', { name: 'Title' });
	const chip = page.getByRole('button', { name: /^Search: loop/ });
	await page.getByRole('button', { name: 'Customize', exact: true }).click();
	await page.getByRole('dialog').getByRole('searchbox', { name: 'Search' }).fill('loop');
	await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
	await title.getByRole('button').click();
	await page.getByRole('button', { name: 'Show more (150 left)' }).click();
	await expect(rows).toHaveCount(200);

	const link = rows.nth(170).getByRole('link');
	await link.scrollIntoViewIfNeeded();
	const name = await link.textContent();
	const before = await page.evaluate(() => scrollY);
	await link.click();
	await expect(page).toHaveURL(/\/activity\//);
	// What the rider typed stays out of the address.
	await page.goBack();
	await expect(page).toHaveURL(/\/activities\?(?!.*loop)/);
	await expect(chip).toBeVisible();
	await expect(title).toHaveAttribute('aria-sort', 'ascending');
	await expect(rows).toHaveCount(200);
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
	await expect(rows.nth(170).getByRole('link')).toHaveText(name!);
	await expect(link).toBeInViewport();

	// Other filters start the list at its first page; the tab opens it fresh.
	await chip.click();
	await expect(rows).toHaveCount(100);
	await rows.first().getByRole('link').click();
	await expect(page).toHaveURL(/\/activity\//);
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Activities' })
		.click();
	await expect(rows).toHaveCount(100);
	await expect(title).not.toHaveAttribute('aria-sort', /./);
});
