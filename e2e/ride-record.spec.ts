// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	closeOptions,
	discardRide,
	finishRide,
	openOptions,
	pauseRide,
	pauseRecorded,
	saveRide,
	startRide,
	useSimulator
} from './ride';
import { openSettings } from './settings-panel';

test.use({ permissions: ['geolocation'], geolocation: { latitude: 51.1, longitude: 3.7 } });

/** Open the sheet, choose the simulator and an FTP, and start the named record. */
async function start(page: Page, name: RegExp) {
	await page.locator('.setup').click();
	await page.getByLabel('Simulator').check();
	await page.getByLabel('FTP (W)').fill('250');
	await page.getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name }).first().click();
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
}

async function finish(page: Page) {
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await page.getByRole('button', { name: 'Finish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Save ride' })).toBeVisible();
}

test('an interval ridden twice gets two rows on the finish screen', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await start(page, /^Start (?!Free|Outside)/);

	const title = page.locator('.record h2');
	const skip = page.getByRole('button', { name: 'Skip' });
	await expect(async () => {
		await skip.click();
		await expect(title).toHaveText(/^Interval 1 of/, { timeout: 1500 });
	}).toPass();
	await page.waitForTimeout(2500);
	await skip.click();
	await page.waitForTimeout(1500);
	await page.getByRole('button', { name: 'Back' }).click();
	await expect(title).toHaveText(/^Interval 1 of/);
	await page.waitForTimeout(2500);
	await finish(page);

	// Interval 1 twice and interval 2 once, all cut short.
	await expect(page.getByText('Unfinished')).toHaveCount(3);
	await expect(page.locator('.f-art canvas')).toBeVisible();
	expect(errors).toEqual([]);
});

test('the record stands beside the figures on a wide screen and fills it', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	await page.goto('/player');
	await start(page, /^Start Free/);
	const ride = (await page.locator('.record').boundingBox())!;
	const disc = (await page.locator('.record canvas').boundingBox())!;
	const time = (await page.locator('.record .big').boundingBox())!;
	expect(ride.width).toBeGreaterThan(1380);
	expect(time.x).toBeGreaterThan(disc.x + disc.width / 2);

	await page.waitForTimeout(2500);
	await finish(page);
	// Every ride keeps its record on the finish screen, not only a workout.
	await expect(page.locator('.f-art canvas')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Free ride' })).toBeVisible();
	await expect(page.getByText('Load', { exact: true })).toBeVisible();
});

test('the intensity slider shows the chosen percentage at once', async ({ page }) => {
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await start(page, /^Start (?!Free|Outside)/);
	const slider = page.getByRole('slider', { name: 'Intensity' });
	await expect(slider).toHaveValue('100');
	await slider.press('ArrowRight');
	await expect(page.locator('.vol output')).toHaveText('101%');
	await expect(slider).toHaveValue('101');
});

/** A figure of the row, by its dt label. */
function figure(ride: Locator, name: string) {
	return ride.locator('dl.duo > div').filter({ hasText: name }).locator('dd');
}

/** Seconds of an m:ss or h:mm:ss clock text. */
function clockSeconds(text: string): number {
	return text
		.trim()
		.split(':')
		.map(Number)
		.reduce((total, part) => total * 60 + part, 0);
}

/** Start the library workout on the simulator with an FTP, as the shelf offers it. */
async function startWorkout(page: Page) {
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('250');
	await closeOptions(page);
	await page
		.getByRole('button', { name: /^Start (?!Free|Outside)/ })
		.first()
		.click();
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
}

/** Hide the page as the system does before a reload, and wait for the recovery copy. */
async function hidePage(page: Page) {
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	const stored = () =>
		page.evaluate(
			() =>
				new Promise<number>((resolve, reject) => {
					const open = indexedDB.open('tmw');
					open.onerror = () => reject(open.error);
					open.onsuccess = () => {
						const db = open.result;
						const count = db
							.transaction('riding.checkpoints')
							.objectStore('riding.checkpoints')
							.count();
						count.onsuccess = () => {
							db.close();
							resolve(count.result);
						};
						count.onerror = () => reject(count.error);
					};
				})
		);
	await expect.poll(stored).toBeGreaterThan(0);
}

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

/** Save a body weight, so the simulator turns power into speed and shifting can ask. */
async function weigh(page: Page) {
	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^Weight/ }).click();
	const weight = page.getByRole('dialog', { name: 'Body weight' });
	await weight.getByRole('textbox', { name: 'Body weight' }).fill('72');
	await weight.getByLabel('From', { exact: true }).fill('2026-01-05');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(weight.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');
}

/** Import the Kemmel loop in the sheet; it is chosen at once. */
async function importKemmel(page: Page) {
	await page.getByLabel('Import a GPX route').setInputFiles({
		name: 'kemmel.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx)
	});
	await expect(page.getByText('Saved “Kemmel loop”')).toBeVisible();
}

/** A 1x1 transparent PNG stands in for every OpenStreetMap tile: no real network. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

test('the disc, the title and Pause fit every screen without scrolling', async ({ page }) => {
	for (const [width, height] of [
		[390, 844],
		[360, 640],
		[844, 390],
		[1392, 850]
	]) {
		await page.setViewportSize({ width, height });
		await page.goto('/player');
		await useSimulator(page);
		await startRide(page, 'free ride');
		const ride = page.getByRole('region', { name: 'Live ride' });
		await expect(ride).toBeVisible();
		const pause = page.getByRole('button', { name: 'Pause', exact: true });
		for (const spot of [ride.locator('canvas'), ride.locator('h2'), pause]) {
			await expect(spot).toBeVisible();
			const box = await spot.boundingBox();
			expect(box!.y).toBeGreaterThanOrEqual(0);
			expect(box!.y + box!.height).toBeLessThanOrEqual(height);
		}
		const overflow = await page.evaluate(() => {
			const root = document.scrollingElement ?? document.documentElement;
			return {
				x: root.scrollWidth - window.innerWidth,
				y: root.scrollHeight - window.innerHeight
			};
		});
		expect(overflow.x).toBeLessThanOrEqual(0);
		expect(overflow.y).toBeLessThanOrEqual(0);
		await discardRide(page);
	}
});

test('a simulated workout plays to the activity page', async ({ page }) => {
	await startWorkout(page);
	await page.waitForTimeout(2500);
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
});

test('one minute more adds a minute to the step', async ({ page }) => {
	await startWorkout(page);
	const ride = page.getByRole('region', { name: 'Live ride' });
	const toGo = figure(ride, 'To go');
	const before = clockSeconds((await toGo.textContent()) ?? '');
	await page.getByRole('button', { name: 'One minute more' }).click();
	await expect
		.poll(async () => clockSeconds((await toGo.textContent()) ?? '') - before)
		.toBeGreaterThanOrEqual(55);
	expect(clockSeconds((await toGo.textContent()) ?? '') - before).toBeLessThanOrEqual(61);
	await discardRide(page);
});

test('the line under the title judges the power under when ERG is off', async ({ page }) => {
	await startWorkout(page);
	const ride = page.getByRole('region', { name: 'Live ride' });
	await page.locator('body').press('e');
	await expect(ride.getByText('ERG off: you set the resistance.')).toBeVisible();
	await expect(ride.locator('h2 + p')).toContainText(/^\d+ W under$/, { timeout: 10000 });
	await discardRide(page);
});

test('a paused ride time stands still', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.locator('p.big')).toContainText(/^0:0[2-9]$/, { timeout: 15000 });
	await pauseRide(page);
	const frozen = await ride.locator('p.big').textContent();
	await page.waitForTimeout(5000);
	expect(await ride.locator('p.big').textContent()).toBe(frozen);
});

test('a reload on the finish screen offers the ride again', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByText(/^0:0[2-9]$/)).toBeVisible({ timeout: 15000 });
	await finishRide(page);
	// The system hides the page before a reload; the cockpit writes its recovery copy then.
	await hidePage(page);
	// The rider confirms the browser's leave prompt.
	page.on('dialog', (dialog) => dialog.accept());
	await page.reload();
	const prompt = page.getByRole('region', { name: 'An unsaved ride' });
	await expect(prompt).toBeVisible();
	await expect(prompt.getByRole('button', { name: 'Save this ride' })).toBeVisible();
});

test('discard needs two taps', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	await pauseRecorded(page);
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	// The first tap only asks; the ride is still there.
	await expect(page.getByRole('heading', { name: 'Discard this ride?' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Keep riding' })).toBeFocused();
	await expect(ride).toBeVisible();
	await page.getByRole('button', { name: 'Keep riding' }).click();
	// Keeping riding resumes the ride; the panel closes.
	await expect(page.getByRole('region', { name: 'Ride paused' })).toHaveCount(0);
	await expect(ride).toBeVisible();
	await pauseRide(page);
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	await expect(ride).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
});

test('a course ride shifts virtual gears', async ({ page }) => {
	await weigh(page);
	await page.goto('/player');
	await openOptions(page);
	await importKemmel(page);
	await expect(page.getByLabel('Course')).toHaveValue(/^route:/);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByRole('checkbox', { name: 'Virtual shifting' }).check();
	await closeOptions(page);
	await startRide(page, 'Kemmel loop');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	await expect(figure(ride, 'Gear')).toContainText('12/24');
	await expect(page.getByRole('slider', { name: 'Slope felt' })).toBeVisible();
	await page.getByRole('button', { name: 'Harder gear' }).click();
	await expect(figure(ride, 'Gear')).toContainText('13/24');
	await discardRide(page);
});

test('the map asks for tiles only when it opens', async ({ page, context }) => {
	let tiles = 0;
	await context.route('https://tile.openstreetmap.org/**', (route) => {
		tiles++;
		return route.fulfill({
			status: 200,
			contentType: 'image/png',
			headers: { 'access-control-allow-origin': '*' },
			body: PNG
		});
	});
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').check();
	await expect(page.getByText('Tiles on')).toBeVisible();
	await page.goto('/player');
	await startRide(page, 'outside');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	await page.waitForTimeout(2000);
	expect(tiles).toBe(0);
	await page.getByRole('button', { name: 'Map', exact: true }).click();
	const map = page.getByRole('dialog', { name: 'Live map of the recording' });
	await expect(map).toBeVisible();
	await expect.poll(() => tiles).toBeGreaterThan(0);
	await map.getByRole('button', { name: 'Close' }).click();
	await discardRide(page);
});

test('every button is named and 48 px, and focus returns after the sheet', async ({ page }) => {
	await startWorkout(page);
	const ride = page.getByRole('region', { name: 'Live ride' });
	await pauseRide(page);
	const panel = page.getByRole('region', { name: 'Ride paused' });
	for (const scope of [ride, panel]) {
		for (const button of await scope.getByRole('button').all()) {
			const name = (await button.getAttribute('aria-label')) ?? (await button.textContent()) ?? '';
			expect(name.trim()).not.toBe('');
			const box = await button.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
		}
	}
	// Focus returns to the button that opened the sheet.
	const opener = panel.getByRole('button', { name: /Sensors and options/ });
	await opener.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('dialog', { name: 'Sensors and options' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(opener).toBeFocused();
});

test('reduced motion draws no frames between readings', async ({ page }) => {
	await page.addInitScript(() => {
		const counter = { frames: 0 };
		Object.assign(window, { __rideFrames: counter });
		const original = window.requestAnimationFrame.bind(window);
		window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
			counter.frames++;
			return original(callback);
		};
	});
	const frames = () =>
		page.evaluate(
			() => (window as unknown as { __rideFrames: { frames: number } }).__rideFrames.frames
		);
	// ERG off: the simulated rider's power moves with the resistance slider.
	const jumpResistance = async () => {
		await page.locator('body').press('e');
		await expect(page.getByText('ERG off: you set the resistance.')).toBeVisible();
		const slider = page.getByRole('slider', { name: 'Resistance' });
		for (const value of ['40', '60', '80']) {
			await slider.fill(value);
			await page.waitForTimeout(700);
		}
	};
	// Control: with motion allowed, the gliding label draws frames while the power moves.
	await startWorkout(page);
	await jumpResistance();
	expect(await frames()).toBeGreaterThan(5);
	await discardRide(page);

	// Reduced motion: the same ride jumps from reading to reading, drawing no frames.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.reload();
	await startWorkout(page);
	await page.locator('body').press('e');
	await expect(page.getByText('ERG off: you set the resistance.')).toBeVisible();
	const before = await frames();
	const slider = page.getByRole('slider', { name: 'Resistance' });
	for (const value of ['40', '60', '80']) {
		await slider.fill(value);
		await page.waitForTimeout(700);
	}
	expect((await frames()) - before).toBeLessThanOrEqual(2);
	await discardRide(page);
});

test('the last watts do not stay on screen during a pause', async ({ page }) => {
	await startWorkout(page);
	const ride = page.getByRole('region', { name: 'Live ride' });
	// Without ERG the line under the title compares the measured watts with the target.
	await page.locator('body').press('e');
	const watts = ride.locator('h2 + p').filter({ hasText: /^\s*\d+ W under\s*$/ });
	await expect(watts).toHaveCount(1, { timeout: 10000 });
	await pauseRide(page);
	await expect(watts).toHaveCount(0);
});
