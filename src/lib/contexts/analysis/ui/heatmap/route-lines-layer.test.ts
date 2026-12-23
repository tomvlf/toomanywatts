// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEATMAP_TILE_SIZE, type HeatmapTileRenderer } from '../../application/dto';
import { routeLinesLayer } from './route-lines-layer';

/** Minimal Leaflet stand-in: GridLayer just records the options it was built with. */
const instances: { options: unknown }[] = [];
class FakeGridLayer {
	constructor(options: unknown) {
		instances.push({ options });
	}
}
const kit = { GridLayer: FakeGridLayer } as unknown as typeof import('leaflet');

type Coords = { z: number; x: number; y: number };
type Done = (error: null | undefined, tile: HTMLElement) => void;
/** The protected Leaflet surface the layer implements, exposed for the test. */
type TileSource = {
	createTile(coords: Coords, done: Done): HTMLElement;
};

const renderer = (pixels: Uint8ClampedArray<ArrayBuffer> | null) =>
	({
		tile: vi.fn(async () => pixels),
		setColours: vi.fn(),
		close: vi.fn()
	}) satisfies HeatmapTileRenderer;

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	instances.length = 0;
});

describe('routeLinesLayer', () => {
	it('builds a grid layer with the heatmap tile size and a raised z-index', () => {
		routeLinesLayer(kit, renderer(null));
		expect(instances).toHaveLength(1);
		expect(instances[0]!.options).toEqual({ tileSize: HEATMAP_TILE_SIZE, zIndex: 2 });
	});

	it('returns a tile-sized canvas and answers done with it when no ride crosses the tile', async () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
		const draw = renderer(null);
		const layer = routeLinesLayer(kit, draw) as unknown as TileSource;
		const done = vi.fn<Done>();
		const tile = layer.createTile({ z: 15, x: 16384, y: 10792 }, done);

		expect(tile).toBeInstanceOf(HTMLCanvasElement);
		expect((tile as HTMLCanvasElement).width).toBe(HEATMAP_TILE_SIZE);
		expect((tile as HTMLCanvasElement).height).toBe(HEATMAP_TILE_SIZE);
		expect(draw.tile).toHaveBeenCalledWith(15, 16384, 10792);
		await vi.waitFor(() => expect(done).toHaveBeenCalledOnce());
		expect(done).toHaveBeenCalledWith(undefined, tile);
	});

	it('paints the pixels the worker returns into the tile canvas', async () => {
		const putImageData = vi.fn<(image: ImageData, x: number, y: number) => void>();
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
			putImageData
		} as unknown as CanvasRenderingContext2D);
		class FakeImageData {
			constructor(
				readonly data: Uint8ClampedArray,
				readonly width: number,
				readonly height: number
			) {}
		}
		vi.stubGlobal('ImageData', FakeImageData);

		const pixels = new Uint8ClampedArray(HEATMAP_TILE_SIZE * HEATMAP_TILE_SIZE * 4);
		const draw = renderer(pixels);
		const layer = routeLinesLayer(kit, draw) as unknown as TileSource;
		const done = vi.fn<Done>();
		const tile = layer.createTile({ z: 15, x: 1, y: 2 }, done);

		await vi.waitFor(() => expect(done).toHaveBeenCalledOnce());
		expect(putImageData).toHaveBeenCalledOnce();
		const [image, x, y] = putImageData.mock.calls[0]!;
		expect(image).toBeInstanceOf(FakeImageData);
		expect(image.data).toBe(pixels);
		expect(image.width).toBe(HEATMAP_TILE_SIZE);
		expect(image.height).toBe(HEATMAP_TILE_SIZE);
		expect([x, y]).toEqual([0, 0]);
		expect(done).toHaveBeenCalledWith(undefined, tile);
	});
});
