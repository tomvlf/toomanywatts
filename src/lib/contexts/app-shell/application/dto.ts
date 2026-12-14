// SPDX-License-Identifier: Apache-2.0
export type { BasemapChoice } from '../domain/basemap';
import type { BasemapChoice } from '../domain/basemap';
export type { ColorScheme, ColorSchemeChoice } from '../domain/color-scheme';
import type { ColorSchemeChoice } from '../domain/color-scheme';

/** Everything a Leaflet map needs to draw and credit one tile layer. */
export type TileLayerDto = Readonly<{
	host: string;
	url: string;
	maxZoom: number;
	attribution: string;
	attributionUrl: string;
	referrerPolicy: 'origin';
	crossOrigin: 'anonymous';
}>;

/** The chosen basemap; `tiles` is null for the offline grid. */
export type BasemapDto = Readonly<{ choice: BasemapChoice; tiles: TileLayerDto | null }>;

/** The chosen color scheme; "system" follows the device's light or dark preference. */
export type ColorSchemeDto = Readonly<{ choice: ColorSchemeChoice }>;
