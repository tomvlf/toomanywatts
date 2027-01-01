// SPDX-License-Identifier: Apache-2.0
import { expect, type Locator, type Page } from '@playwright/test';

/** Every Settings panel: its address and the title of its dialog. */
export const PANELS = {
	devices: 'Devices',
	import: 'Import',
	permissions: 'Permissions',
	storage: 'Storage',
	analysis: 'Analysis',
	doubles: 'Double activities',
	snapshots: 'Snapshots',
	bike: 'Bike',
	colors: 'Color scheme',
	language: 'Language',
	status: 'Status',
	licenses: 'Licenses & credits',
	erase: 'Erase local data',
	intervals: 'Intervals.icu',
	ai: 'Chat',
	map: 'Map background',
	backups: 'Backups',
	climbs: 'Climbs'
} as const;
export type PanelId = keyof typeof PANELS;

/** The dialog of one panel, open or not. */
export const settingsPanel = (page: Page, id: PanelId): Locator =>
	page.getByRole('dialog', { name: PANELS[id], exact: true });

/** Go straight to one Settings panel by its address. */
export async function openSettings(page: Page, id: PanelId): Promise<Locator> {
	await page.goto(`/settings#${id}`);
	const panel = settingsPanel(page, id);
	// A cold dev server compiles the app on the first visit, which can take over 5 s.
	await expect(panel).toBeVisible({ timeout: 20000 });
	return panel;
}

/** Close the open panel with the keyboard and wait for the map. */
export async function closeSettings(page: Page): Promise<void> {
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
}
