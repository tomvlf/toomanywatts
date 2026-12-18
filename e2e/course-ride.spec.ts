// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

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

test('imports a GPX route on the start form and keeps it on this device', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByText('Route “Kemmel loop” stored on this device only.')).toBeVisible();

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
	await expect(page.getByLabel('Import a GPX route')).toBeVisible();
	await page.getByLabel('Sport').selectOption('run');
	await expect(page.getByLabel('Import a GPX route')).toHaveCount(0);
});
