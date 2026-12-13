// SPDX-License-Identifier: Apache-2.0
export type { BasemapChoice } from '../domain/basemap';
import type { BasemapChoice } from '../domain/basemap';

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
