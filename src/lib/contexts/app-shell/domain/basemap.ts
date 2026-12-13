// SPDX-License-Identifier: Apache-2.0
/**
 * Basemap: the picture drawn under every map. "none" is the offline grid, which makes no
 * network requests. "openstreetmap" draws OpenStreetMap's standard raster tiles. They are
 * fetched from tile.openstreetmap.org only after the athlete opts in. The provider list is
 * closed: each entry needs a matching img-src origin in the production CSP, so the app
 * never takes a tile URL typed by the user.
 */
export const BASEMAP_CHOICES = ['none', 'openstreetmap'] as const;
export type BasemapChoice = (typeof BASEMAP_CHOICES)[number];
/** Off until chosen: the area being viewed must not leave the device without consent. */
export const DEFAULT_BASEMAP: BasemapChoice = 'none';

/** One raster tile source, in the form Leaflet's tileLayer needs. */
export interface TileProvider {
	/** Hostname disclosed to the athlete; it must match the CSP img-src entry. */
	readonly host: string;
	readonly url: string;
	readonly maxZoom: number;
	/** Credit the provider's licence requires next to the map. */
	readonly attribution: string;
	readonly attributionUrl: string;
	/**
	 * The app serves Referrer-Policy: no-referrer, but the OSM tile usage policy rejects
	 * requests without a Referer. Tiles opt into sending the app origin only, never the path.
	 */
	readonly referrerPolicy: 'origin';
}

/** OpenStreetMap Foundation standard tiles, https://operations.osmfoundation.org/policies/tiles/ */
export const OPENSTREETMAP: TileProvider = Object.freeze({
	host: 'tile.openstreetmap.org',
	url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
	maxZoom: 19,
	attribution: '© OpenStreetMap contributors',
	attributionUrl: 'https://www.openstreetmap.org/copyright',
	referrerPolicy: 'origin'
});

/** Narrow untrusted input, such as a stored string, to a known basemap. */
export function isBasemapChoice(value: unknown): value is BasemapChoice {
	return typeof value === 'string' && (BASEMAP_CHOICES as readonly string[]).includes(value);
}

/** The tile source for a choice, or null for the offline grid. */
export function tileProviderFor(choice: BasemapChoice): TileProvider | null {
	return choice === 'openstreetmap' ? OPENSTREETMAP : null;
}
