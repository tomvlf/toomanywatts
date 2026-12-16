// SPDX-License-Identifier: Apache-2.0
import { HEATMAP_TILE_SIZE, type HeatmapTileRenderer } from '../../application/dto';

/**
 * A Leaflet grid layer whose tiles are canvases the heatmap worker fills. Leaflet is
 * passed in because it loads lazily with the page. A tile no ride crosses stays empty.
 */
export function routeLinesLayer(
	kit: typeof import('leaflet'),
	draw: HeatmapTileRenderer
): import('leaflet').GridLayer {
	class RouteLines extends kit.GridLayer {
		protected createTile(
			coords: import('leaflet').Coords,
			done: import('leaflet').DoneCallback
		): HTMLElement {
			const canvas = document.createElement('canvas');
			canvas.width = HEATMAP_TILE_SIZE;
			canvas.height = HEATMAP_TILE_SIZE;
			void draw.tile(coords.z, coords.x, coords.y).then((pixels) => {
				if (pixels) {
					canvas
						.getContext('2d')
						?.putImageData(new ImageData(pixels, HEATMAP_TILE_SIZE, HEATMAP_TILE_SIZE), 0, 0);
				}
				done(undefined, canvas);
			});
			return canvas;
		}
	}
	return new RouteLines({ tileSize: HEATMAP_TILE_SIZE, zIndex: 2 });
}
