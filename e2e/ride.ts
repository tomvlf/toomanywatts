// SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';

/**
 * The common steps of a ride on the record, as the plan's section 11 names them. Every spec
 * reaches the cockpit through these, so a rename of the screen changes one file.
 */

/** Open the sensors and options sheet, from the start shelf or the pause panel. */
export async function openOptions(page: Page) {
	await page.getByRole('button', { name: /Sensors and options/ }).click();
	await expect(page.getByRole('heading', { name: 'Sensors and options' })).toBeVisible();
}

/** Close the sheet with Escape, as a rider would; focus returns to the button that opened it. */
export async function closeOptions(page: Page) {
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'Sensors and options' })).toHaveCount(0);
}

/** Choose the simulator in the sheet; a planned session cannot be simulated. */
export async function useSimulator(page: Page) {
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
}

/** Start the record the shelf offers under this name: "free ride", "outside", a workout's name. */
export async function startRide(page: Page, name: string) {
	await page.getByRole('button', { name: `Start ${name}` }).click();
}

/** Pause; the panel over the lower half of the screen. */
export async function pauseRide(page: Page) {
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await expect(page.getByRole('region', { name: 'Ride paused' })).toBeVisible();
}

/**
 * Pause once at least one second is recorded. The panel's Finish and Discard stay disabled
 * until then, and a paused recording stands still, so the second must pass before pausing.
 */
export async function pauseRecorded(page: Page) {
	await pauseRide(page);
	if (await page.getByRole('button', { name: 'Finish', exact: true }).isDisabled()) {
		await page.getByRole('button', { name: 'Resume' }).click();
		await page.waitForTimeout(1250);
		await pauseRide(page);
	}
}

/** Finish from the pause panel; the finish screen waits for Save ride or Discard. */
export async function finishRide(page: Page) {
	await pauseRecorded(page);
	await page.getByRole('button', { name: 'Finish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Save ride' })).toBeVisible();
}

/** Save the frozen ride; the activity page opens. */
export async function saveRide(page: Page) {
	await page.getByRole('button', { name: 'Save ride' }).click();
}

/** Discard from the pause panel, with its second, deliberate tap. */
export async function discardRide(page: Page) {
	await pauseRecorded(page);
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Keep riding' })).toBeFocused();
	await page.getByRole('button', { name: 'Discard', exact: true }).click();
}
