// SPDX-License-Identifier: Apache-2.0
/**
 * @file The information about maps, colours, language and credits that pages may use.
 */

export type { BasemapChoice } from '../domain/basemap';
import type { BasemapChoice } from '../domain/basemap';
export type { ColorScheme, ColorSchemeChoice } from '../domain/color-scheme';
import type { ColorSchemeChoice } from '../domain/color-scheme';
export type { LanguageChoice } from '../domain/language';
import type { LanguageChoice } from '../domain/language';

/** Everything a Leaflet map needs to draw and credit one tile layer. */
export type TileLayerDto = Readonly<{
	/** The website the pictures come from, shown to the athlete. */
	host: string;
	/** The address of one picture, with places for its position. */
	url: string;
	/** The closest zoom the website offers. */
	maxZoom: number;
	/** The credit that must stand beside the map. */
	attribution: string;
	/** Where that credit links to. */
	attributionUrl: string;
	/** Tells the website which app asks, never which page. */
	referrerPolicy: 'origin';
	/** Lets the browser keep the pictures without wasting space. */
	crossOrigin: 'anonymous';
}>;

/** The chosen basemap; `tiles` is null for the offline grid. */
export type BasemapDto = Readonly<{ choice: BasemapChoice; tiles: TileLayerDto | null }>;

/** The chosen color scheme; "system" follows the device's light or dark preference. */
export type ColorSchemeDto = Readonly<{ choice: ColorSchemeChoice }>;

/** The chosen language; "system" follows the browser's languages. */
export type LanguageDto = Readonly<{ choice: LanguageChoice }>;

export type { DataCredit, LibraryCredit, PortedCredit } from '../domain/credits';
import type { Credits } from '../domain/credits';

/** Licenses & credits for Settings. */
export type CreditsDto = Credits;
