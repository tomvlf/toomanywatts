// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import {
	closeOptions,
	discardRide,
	finishRide,
	openOptions,
	pauseRide,
	saveRide,
	startRide
} from './ride';

/** A 1 km route climbing 40 m, with measured elevation on every point. */
const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>Kemmel loop</name><trkseg>
${Array.from(
	{ length: 11 },
	(_, i) =>
		`<trkpt lat="${(50.78 + i * 0.0009).toFixed(4)}" lon="2.81"><ele>${40 + i * 4}</ele></trkpt>`
).join('\n')}
</trkseg></trk></gpx>`;

/** Save a body weight, so the simulator turns power into speed. */
async function weigh(page: import('@playwright/test').Page) {
	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^Weight/ }).click();
	const weight = page.getByRole('dialog', { name: 'Body weight' });
	await weight.getByRole('textbox', { name: 'Body weight' }).fill('72');
	await weight.getByLabel('From', { exact: true }).fill('2026-01-05');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(weight.getByRole('status')).toContainText('Saved · 2026-01-05');
	await page.keyboard.press('Escape');
}

/** Import the Kemmel loop in the sheet; it is chosen at once. */
async function importKemmel(page: import('@playwright/test').Page) {
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByText('Saved “Kemmel loop”')).toBeVisible();
}

test('imports a GPX route in the sheet and keeps it on this device', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await openOptions(page);
	await importKemmel(page);

	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'broken.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from('<gpx><trk>')
	});
	await expect(
		page.getByText(/^Could not import the route: .+\. Choose another GPX file\.$/)
	).toBeVisible();
});

test('offers the GPX import only where a course can be ridden', async ({ page }) => {
	await page.goto('/player');
	await openOptions(page);
	await expect(page.getByLabel('Import a GPX route')).toBeVisible();
	await closeOptions(page);
	await page.getByRole('radio', { name: 'Run' }).click();
	await openOptions(page);
	await expect(page.getByLabel('Import a GPX route')).toHaveCount(0);
});

test('rides an imported route on the simulator and changes difficulty from the cockpit', async ({
	page
}) => {
	await weigh(page);

	await page.goto('/player');
	await openOptions(page);
	await importKemmel(page);
	// The imported route is chosen at once.
	await expect(page.getByLabel('Course')).toHaveValue(/^route:/);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
	await startRide(page, 'Kemmel loop');

	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	// The grade under the rider is the title; the distance left is the large figure.
	await expect(ride.getByRole('heading', { level: 2 })).toContainText('%');
	const slope = page.getByRole('slider', { name: 'Slope felt' });
	await expect(slope).toHaveValue('50');
	// The simulator's speed moves the rider along; the distance left shrinks.
	await expect(ride.getByText(/^\d{1,3} ?m$/)).toBeVisible({ timeout: 10_000 });
	// The manual target gives way to the course.
	await pauseRide(page);
	await openOptions(page);
	await expect(page.getByLabel('Control')).toHaveCount(0);
	await closeOptions(page);
	await page.getByRole('button', { name: 'Resume' }).click();

	// − and + change the difficulty; the slider follows.
	await page.locator('body').press('+');
	await expect(slope).toHaveValue('60');
	await page.locator('body').press('-');
	await expect(slope).toHaveValue('50');

	await discardRide(page);
	await expect(ride).toHaveCount(0);
});

test('saves a course ride under the course name, as an indoor activity', async ({ page }) => {
	await weigh(page);

	await page.goto('/player');
	await openOptions(page);
	await importKemmel(page);
	await expect(page.getByLabel('Course')).toHaveValue(/^route:/);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
	await startRide(page, 'Kemmel loop');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await expect(page.getByText('Indoor on Kemmel loop')).toBeVisible();
});
