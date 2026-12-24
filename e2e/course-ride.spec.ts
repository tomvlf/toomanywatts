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
	await page.getByText('More options').click();
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByText('Saved “Kemmel loop”')).toBeVisible();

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
	await page.getByText('More options').click();
	await expect(page.getByLabel('Import a GPX route')).toBeVisible();
	await page.getByRole('radio', { name: 'Run' }).click();
	await expect(page.getByLabel('Import a GPX route')).toHaveCount(0);
});

test('rides an imported route on the simulator and changes difficulty from the cockpit', async ({
	page
}) => {
	// The simulator turns power into speed only with a body weight; without one the rider holds.
	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^Weight/ }).click();
	const weight = page.getByRole('dialog', { name: 'Body weight' });
	await weight.getByRole('textbox', { name: 'Body weight' }).fill('72');
	await weight.getByLabel('From', { exact: true }).fill('2026-01-05');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(weight.getByText('Saved · 2026-01-05')).toBeVisible();

	await page.goto('/player');
	await page.getByText('More options').click();
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByText('Saved “Kemmel loop”')).toBeVisible();
	// The imported route is chosen at once.
	await expect(page.getByLabel('Course')).toHaveValue(/^route:/);
	await page.getByRole('radio', { name: 'Simulator' }).click();
	await page.getByRole('button', { name: 'Start ride' }).click();

	const card = page.getByRole('region', { name: 'Course' });
	await expect(card).toBeVisible();
	await expect(card.getByText('Kemmel loop')).toBeVisible();
	await expect(card.getByText('Difficulty 50 %')).toBeVisible();
	// The simulator's speed moves the rider along; the manual target gives way to the course.
	await expect(card.getByText(/^\d+ m of 1\.0 km$/)).not.toHaveText('0 m of 1.0 km', {
		timeout: 10_000
	});
	await expect(page.getByLabel('Control')).toHaveCount(0);

	await card.getByRole('button', { name: 'Harder' }).click();
	await expect(card.getByText('Difficulty 60 %')).toBeVisible();
	await page.locator('body').press('-');
	await expect(card.getByText('Difficulty 50 %')).toBeVisible();

	await page.getByRole('button', { name: 'Discard session' }).click();
	await page.getByRole('button', { name: 'Yes, discard' }).click();
	await expect(card).toHaveCount(0);
});

test('saves a course ride under the course name, as an indoor activity', async ({ page }) => {
	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^Weight/ }).click();
	const weight = page.getByRole('dialog', { name: 'Body weight' });
	await weight.getByRole('textbox', { name: 'Body weight' }).fill('72');
	await weight.getByLabel('From', { exact: true }).fill('2026-01-05');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(weight.getByText('Saved · 2026-01-05')).toBeVisible();

	await page.goto('/player');
	await page.getByText('More options').click();
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByLabel('Course')).toHaveValue(/^route:/);
	await page.getByRole('radio', { name: 'Simulator' }).click();
	await page.getByRole('button', { name: 'Start ride' }).click();
	await expect(page.getByRole('region', { name: 'Course' })).toBeVisible();
	const finish = page.getByRole('button', { name: 'Finish and save' });
	await expect(finish).toBeEnabled({ timeout: 10_000 });
	await finish.click();
	await expect(page).toHaveURL(/\/activity\//);
	await expect(page.getByText('Indoor on Kemmel loop')).toBeVisible();
});
