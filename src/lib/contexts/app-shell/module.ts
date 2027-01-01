// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the frame around the pages together: navigation, colours, maps and credits.
 */

import { ChooseBasemap } from './application/use-cases/ChooseBasemap';
import { readBasemap } from './application/queries/basemap';
import { readColorScheme } from './application/queries/color-scheme';
import { readCredits } from './application/queries/credits';
import { readLanguage } from './application/queries/language';
import { ChooseColorScheme } from './application/use-cases/ChooseColorScheme';
import { ChooseLanguage } from './application/use-cases/ChooseLanguage';
import type { TileLayerDto } from './application/dto';
import { localBasemapStore } from './infrastructure/repositories/basemap.local';
import { localColorSchemeStore } from './infrastructure/repositories/color-scheme.local';
import { localLanguageStore } from './infrastructure/repositories/language.local';
import { fileSaverPlugin, saveFile } from './infrastructure/gateways/save-file';
import { browserTileCache } from './infrastructure/gateways/tile-cache.browser';

export { register } from './infrastructure/module';
/** Register the offline service worker; the shell calls it once on supported browsers. */
export { register as registerServiceWorker } from './infrastructure/pwa/register';
/** Which platform runs the app: a plain browser or a native shell. */
export { currentPlatform, isNative } from './infrastructure/gateways/platform';
/** The way to save a file in the Android app; undefined in a browser, which has its own. */
export function phoneFileSave() {
	const plugin = fileSaverPlugin();
	return plugin && ((content: Blob | Response, options: { fileName: string }) => saveFile(content, options, plugin));
}
export type { AppPlatform } from './infrastructure/gateways/platform';

/** Give Settings the current basemap, including a storage failure it must report. */
export const basemap = () => readBasemap(localBasemapStore());
/** Bind the Settings toggle to the device-local preference and the tile cache. */
export const chooseBasemap = () => ChooseBasemap(localBasemapStore(), browserTileCache());
/**
 * Tiles for a map page, or null for the offline grid. A read failure keeps the grid, the
 * safe default that sends nothing. Settings shows the error itself.
 */
export function basemapTiles(): TileLayerDto | null {
	const found = basemap()();
	return found.ok ? found.value.tiles : null;
}

/** Give the shell and Settings the saved color scheme, including a storage failure. */
export const colorScheme = () => readColorScheme(localColorSchemeStore());
/** Bind the Settings chooser to the device-local preference. */
export const chooseColorScheme = () => ChooseColorScheme(localColorSchemeStore());
/** Give the shell and Settings the saved language, including a storage failure. */
export const language = () => readLanguage(localLanguageStore());
/** Bind the Settings chooser to the device-local preference. */
export const chooseLanguage = () => ChooseLanguage(localLanguageStore());
/** Licenses & credits for Settings: fixed at build time, so nothing to read or fail. */
export const credits = readCredits;
