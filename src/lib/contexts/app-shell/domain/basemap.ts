// SPDX-License-Identifier: Apache-2.0
/**
 * Basemap: the picture drawn under every map. "none" is the offline grid, which makes no
 * network requests. "openstreetmap" draws OpenStreetMap's standard raster tiles. They are
 * fetched from tile.openstreetmap.org only after the athlete opts in. The provider list is
 * closed: each entry needs a matching img-src origin in the production CSP, so the app
 * never takes a tile URL typed by the user. Tiles the athlete views are kept in an on-device
 * service-worker cache so maps also work offline; opting out or erasing deletes it.
 */
export const BASEMAP_CHOICES = ['none', 'openstreetmap'] as const;
/** Whether maps show OpenStreetMap tiles or none. */
export type BasemapChoice = (typeof BASEMAP_CHOICES)[number];
/** Off until chosen: the area being viewed must not leave the device without consent. */
export const DEFAULT_BASEMAP: BasemapChoice = 'none';

/** One raster tile source, in the form Leaflet's tileLayer needs. */
export interface TileProvider {
	/** Hostname disclosed to the athlete; it must match the CSP img-src entry. */
	readonly host: string;
	/** The address of one picture, with places for its position. */
	readonly url: string;
	/** The closest zoom the website offers. */
	readonly maxZoom: number;
	/** Credit the provider's licence requires next to the map. */
	readonly attribution: string;
	/** Where the credit links to. */
	readonly attributionUrl: string;
	/**
	 * The app serves Referrer-Policy: no-referrer, but the OSM tile usage policy rejects
	 * requests without a Referer. Tiles opt into sending the app origin only, never the path.
	 */
	readonly referrerPolicy: 'origin';
	/**
	 * Fetch tiles with CORS. An opaque no-cors response would be stored with Chrome's quota
	 * padding of several MB per tile, crowding out training data.
	 */
	readonly crossOrigin: 'anonymous';
}

/** OpenStreetMap Foundation standard tiles, https://operations.osmfoundation.org/policies/tiles/ */
export const OPENSTREETMAP: TileProvider = Object.freeze({
	host: 'tile.openstreetmap.org',
	url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
	maxZoom: 19,
	attribution: '© OpenStreetMap contributors',
	attributionUrl: 'https://www.openstreetmap.org/copyright',
	referrerPolicy: 'origin',
	crossOrigin: 'anonymous'
});

/** Service-worker cache for viewed tiles; both the opt-out and the local erase delete it. */
export const TILE_CACHE = 'tmw-tiles-v1';
/** About 15 to 40 MB of PNG tiles; the oldest are dropped first. */
export const MAX_CACHED_TILES = 1_000;
/** Older cached tiles are refreshed when online and still served when offline. */
export const TILE_REFRESH_MS = 30 * 86_400_000;

/**
 * True only for an OpenStreetMap tile address on its exact host, such as
 * https://tile.openstreetmap.org/15/16754/10974.png. The service worker caches nothing else.
 */
export function isCacheableTileUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return (
			url.protocol === 'https:' &&
			url.host === OPENSTREETMAP.host &&
			!url.search &&
			/^\/\d{1,2}\/\d{1,7}\/\d{1,7}\.png$/.test(url.pathname)
		);
	} catch {
		return false;
	}
}

/** Narrow untrusted input, such as a stored string, to a known basemap. */
export function isBasemapChoice(value: unknown): value is BasemapChoice {
	return typeof value === 'string' && (BASEMAP_CHOICES as readonly string[]).includes(value);
}

/** The tile source for a choice, or null for the offline grid. */
export function tileProviderFor(choice: BasemapChoice): TileProvider | null {
	return choice === 'openstreetmap' ? OPENSTREETMAP : null;
}
