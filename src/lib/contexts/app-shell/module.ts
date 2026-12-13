// SPDX-License-Identifier: Apache-2.0
import { ChooseBasemap } from './application/use-cases/ChooseBasemap';
import { readBasemap } from './application/queries/basemap';
import type { TileLayerDto } from './application/dto';
import { localBasemapStore } from './infrastructure/repositories/basemap.local';
import { browserTileCache } from './infrastructure/gateways/tile-cache.browser';

export { register } from './infrastructure/module';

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
