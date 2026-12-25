// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import {
	closeOptions,
	discardRide,
	finishRide,
	openOptions,
	pauseRecorded,
	pauseRide,
	saveRide,
	startRide,
	useSimulator
} from './ride';

/** Hide the page as the system does before it kills a tab, and wait for the recovery copy. */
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

test('defaults to cycling and routes only selected simulator controls', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	// The free ride's manual control lives in the sheet, opened from the pause panel.
	await pauseRide(page);
	await openOptions(page);
	const sheet = page.getByRole('dialog', { name: 'Sensors and options' });
	await page.getByLabel('Control').selectOption('erg');
	await page.getByLabel('Target').fill('200');
	await page.getByRole('button', { name: 'Apply target' }).click();
	await expect(sheet.getByText('Accepted: ERG (W) 200', { exact: true })).toBeVisible();
	// An emptied target is no target: nothing to apply.
	await page.getByLabel('Target').fill('');
	await expect(page.getByRole('button', { name: 'Apply target' })).toBeDisabled();
	await page.getByLabel('Target').fill('200');
	await page.getByRole('button', { name: 'Apply target' }).click();
	await closeOptions(page);
	await page.getByRole('button', { name: 'Resume' }).click();
	// One tap (or key) steps and sends the target; no typing mid-interval.
	const ride = page.getByRole('region', { name: 'Live ride' });
	await page.getByRole('button', { name: 'More' }).click();
	await expect(ride.getByText('Accepted: ERG (W) 205')).toBeVisible();
	await page.locator('body').press('-');
	await expect(ride.getByText('Accepted: ERG (W) 200')).toBeVisible();
	// Discarding unsaved data takes a second, deliberate tap.
	await pauseRecorded(page);
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Keep riding' })).toBeFocused();
	await page.getByRole('button', { name: 'Keep riding' }).click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await discardRide(page);
	await expect(page.getByRole('region', { name: 'Live ride' })).toHaveCount(0);
	// Running offers only the run's own controls, and no watts anywhere.
	await page.getByRole('radio', { name: 'Run' }).click();
	await openOptions(page);
	await expect(page.getByLabel('Threshold pace (m:ss/km)')).toBeVisible();
	await expect(page.getByLabel('FTP (W)')).toHaveCount(0);
	await closeOptions(page);
	await startRide(page, 'free run');
	await pauseRide(page);
	await openOptions(page);
	await expect(page.getByLabel('Control').locator('option')).toHaveText([
		'Select control',
		'Speed (km/h)',
		'Incline (%)'
	]);
	await closeOptions(page);
	await page.getByRole('button', { name: 'Resume' }).click();
	const main = page.getByRole('region', { name: 'Live ride' });
	await expect(main).toContainText('min/km');
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	await finishRide(page);
	await saveRide(page);
	await expect(page.getByRole('heading', { level: 1, name: 'Run (simulated)' })).toBeVisible();
	await expect(page.getByText(/No eligible load method/)).toBeVisible();
	await page.getByRole('button', { name: 'How this is calculated' }).click();
	await expect(page.getByText('On this device only')).toBeVisible();
});

test('saves a ride after the rider empties a threshold field', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await openOptions(page);
	// An emptied number field is blank, not a threshold of nothing.
	const hr = page.getByLabel('Threshold heart rate (bpm)');
	await hr.fill('150');
	await hr.fill('');
	await closeOptions(page);
	await startRide(page, 'free ride');
	await finishRide(page);
	await saveRide(page);
	await expect(page.getByRole('heading', { level: 1, name: /\(simulated\)$/ })).toBeVisible();
});

test('says when it cannot read the saved thresholds', async ({ page }) => {
	await page.addInitScript(() => {
		const getAll = IDBObjectStore.prototype.getAll;
		IDBObjectStore.prototype.getAll = function (this: IDBObjectStore, ...args) {
			if (this.name === 'analysis.thresholds')
				throw new DOMException('Simulated read failure', 'UnknownError');
			return getAll.apply(this, args);
		};
	});
	await page.goto('/player');
	await expect(page.getByText(/^Cannot read your threshold history: .*Simulated/)).toBeVisible();
});

test('says when it cannot read the opened workout', async ({ page }) => {
	// Fail only the cockpit's own read, after the workout page has opened the workout.
	await page.addInitScript(() => {
		const get = IDBObjectStore.prototype.get;
		IDBObjectStore.prototype.get = function (this: IDBObjectStore, ...args) {
			if (this.name === 'workouts.items' && location.pathname.startsWith('/player'))
				throw new DOMException('Simulated read failure', 'UnknownError');
			return get.apply(this, args);
		};
	});
	await page.goto('/workouts/cadence');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	// The failed read costs only its own record; the rest of the shelf still starts.
	await expect(page.getByText(/^Cannot open workout: .*Simulated/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start free ride' })).toBeEnabled();
});

test('holds navigation away from an unsaved ride until the rider confirms', async ({ page }) => {
	const nav = page.getByRole('navigation', { name: 'Main' });
	// Arrive from another page so the back button stays inside the app.
	await page.goto('/library');
	await nav.getByRole('link', { name: 'Train', exact: true }).click();
	await useSimulator(page);
	await startRide(page, 'free ride');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();

	// The cockpit hides the app navigation while riding.
	await expect(nav).toBeHidden();
	// The back button is held the same way: the panel asks first.
	await page.goBack();
	await expect(page.getByText(/Discard this ride and leave/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Keep riding' })).toBeFocused();
	await page.getByRole('button', { name: 'Keep riding' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await expect(ride).toBeVisible();

	// Confirming discards the ride and continues to the page the rider chose.
	await page.goBack();
	await page.getByRole('button', { name: 'Discard and leave' }).click();
	await expect(page).toHaveURL(/\/library$/);

	// Once nothing is recording, navigation is free again.
	await nav.getByRole('link', { name: 'Coach', exact: true }).click();
	await expect(page).toHaveURL(/\/coach$/);
});

test('asks the browser to confirm closing the tab during an unsaved ride', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	const dialog = page.waitForEvent('dialog');
	await page.close({ runBeforeUnload: true });
	const prompt = await dialog;
	expect(prompt.type()).toBe('beforeunload');
	await prompt.accept();
});

test('opens the saved activity after a save without asking to leave', async ({ page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await finishRide(page);
	await saveRide(page);
	await expect(page).toHaveURL(/\/activity\//);
	await expect(page.getByRole('heading', { level: 1, name: /\(simulated\)$/ })).toBeVisible();
});

test('keeps the screen on only for a rider who opted in, and lets go after the ride', async ({
	page
}) => {
	// Record wake lock traffic; the real API needs a visible, focused tab the runner cannot promise.
	await page.addInitScript(() => {
		const log: string[] = [];
		Object.assign(window, { wakeLog: log });
		Object.defineProperty(navigator, 'wakeLock', {
			value: {
				async request(type: string) {
					log.push(`request ${type}`);
					const sentinel = {
						released: false,
						async release() {
							sentinel.released = true;
							log.push('release');
						}
					};
					return sentinel;
				}
			}
		});
	});
	const wakeLog = () => page.evaluate(() => (window as unknown as { wakeLog: string[] }).wakeLog);
	await page.goto('/player');
	await useSimulator(page);
	await openOptions(page);
	const keepOn = page.getByRole('checkbox', { name: /Keep screen on/ });
	await expect(keepOn).not.toBeChecked();
	await closeOptions(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	expect(await wakeLog()).toEqual([]);
	await discardRide(page);

	await openOptions(page);
	await keepOn.check();
	await closeOptions(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await expect.poll(wakeLog).toEqual(['request screen']);
	await discardRide(page);
	await expect.poll(wakeLog).toEqual(['request screen', 'release']);

	// The choice is remembered for the next visit on this device.
	await page.reload();
	await openOptions(page);
	await expect(page.getByRole('checkbox', { name: /Keep screen on/ })).toBeChecked();
});

test('recovers a ride whose tab was closed before it was saved', async ({ context, page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByText(/^0:0[3-9]$/)).toBeVisible();
	// The system hides the page before killing it; the cockpit writes its recovery copy then.
	await hidePage(page);
	// Closing without the leave prompt stands in for a tab the system killed.
	await page.close();

	const next = await context.newPage();
	await next.goto('/player');
	const prompt = next.getByRole('region', { name: 'An unsaved ride' });
	await expect(prompt).toBeVisible();
	await expect(prompt).toContainText('simulated');
	await prompt.getByRole('button', { name: 'Save this ride' }).click();
	await expect(next).toHaveURL(/\/activity\//);
	await expect(next.getByRole('heading', { level: 1, name: /\(simulated\)$/ })).toBeVisible();

	// A saved ride is no longer offered.
	await next.goto('/player');
	await expect(next.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await expect(next.getByRole('region', { name: 'An unsaved ride' })).toHaveCount(0);
});

test('discards an unsaved ride only after a second tap', async ({ context, page }) => {
	await page.goto('/player');
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByText(/^0:0[2-9]$/)).toBeVisible();
	await hidePage(page);
	// While the first tab still records, another tab never offers its ride.
	const other = await context.newPage();
	await other.goto('/player');
	await expect(other.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await expect(other.getByRole('region', { name: 'An unsaved ride' })).toHaveCount(0);
	await page.close();

	await other.reload();
	const prompt = other.getByRole('region', { name: 'An unsaved ride' });
	await prompt.getByRole('button', { name: 'Discard' }).click();
	await prompt.getByRole('button', { name: 'Keep it' }).click();
	await prompt.getByRole('button', { name: 'Discard' }).click();
	await prompt.getByRole('button', { name: 'Yes, discard' }).click();
	await expect(prompt).toHaveCount(0);
	await other.reload();
	await expect(other.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await expect(other.getByRole('region', { name: 'An unsaved ride' })).toHaveCount(0);
});

test('runs a workout step by step on the simulated trainer', async ({ page }) => {
	await page.goto('/workouts/cadence');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Start Cadence ladder' })).toBeVisible();
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('200');
	// The sound choice is remembered on this device for the next ride.
	const beep = page.getByRole('checkbox', { name: 'Sound cues' });
	await expect(beep).not.toBeChecked();
	await beep.check();
	await closeOptions(page);
	await page.reload();
	await page.goto('/workouts/cadence');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await openOptions(page);
	await expect(beep).toBeChecked();
	await beep.uncheck();
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('200');
	await closeOptions(page);
	await startRide(page, 'Cadence ladder');

	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	// 50% of a 200 W FTP, sent to the trainer in ERG without a manual control.
	await expect(page.getByText('of 100 W', { exact: true })).toBeVisible();
	await expect(page.getByText('then 130 W', { exact: true })).toBeVisible();
	await expect(page.getByText('To go', { exact: true })).toBeVisible();
	const intensity = page.getByRole('slider', { name: 'Intensity' });
	await expect(intensity).toHaveValue('100');
	await expect(page.getByRole('combobox', { name: /^Control/ })).toHaveCount(0);

	// Keys after TrainerDay: arrows change intensity and move between steps.
	await page.locator('body').press('ArrowUp');
	await expect(intensity).toHaveValue('101');
	await expect(page.getByText('of 101 W', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Skip' }).click();
	await expect(page.getByText('of 131 W', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'One minute more' }).click();
	await expect(page.getByText(/^5:5\d$|^6:0\d$/)).toBeVisible();
	await pauseRide(page);
	await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
	await page.getByRole('button', { name: 'Resume' }).click();

	// ERG off hands the trainer back to the rider at a stated resistance.
	await page.locator('body').press('e');
	await expect(page.getByText('ERG off: you set the resistance.')).toBeVisible();
	await expect(page.getByRole('slider', { name: 'Resistance' })).toHaveValue('20');

	await finishRide(page);
	await saveRide(page);
	await expect(page.getByRole('heading', { name: /simulated/ })).toBeVisible();

	// The saved session keeps the workout: laps, intensity history and a target per second.
	const saved = await page.evaluate(
		() =>
			new Promise<unknown[]>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const rows = open.result
						.transaction('riding.sessions')
						.objectStore('riding.sessions')
						.getAll();
					rows.onsuccess = () => resolve(rows.result);
					rows.onerror = () => reject(rows.error);
				};
			})
	);
	const record = (saved as { workout?: Record<string, unknown> }[]).find((row) => row.workout)
		?.workout as {
		workoutId: string;
		ftp: number;
		laps: { index: number; status: string }[];
		intensity: { bias: number }[];
		targetWatts: (number | null)[];
	};
	expect(record).toMatchObject({ workoutId: 'cadence', ftp: 200 });
	expect(record.laps.slice(0, 2).map((lap) => lap.status)).toEqual(['skipped', 'unfinished']);
	expect(record.intensity.at(-1)?.bias).toBe(101);
	expect(record.targetWatts.some((watts) => watts === 131)).toBe(true);
});

test('keeps percent targets and leaves ERG off without an FTP', async ({ page }) => {
	await page.goto('/workouts/cadence');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('');
	await closeOptions(page);
	await startRide(page, 'Cadence ladder');
	await expect(page.getByText('of 50% FTP', { exact: true })).toBeVisible();
	// ERG stays off; asking for it without an FTP is refused and said.
	await expect(page.getByRole('slider', { name: 'Resistance' })).toBeVisible();
	await page.locator('body').press('e');
	await expect(page.getByRole('region', { name: 'Live ride' }).getByRole('alert')).toHaveText(
		'ERG needs your FTP for this workout.'
	);
});
