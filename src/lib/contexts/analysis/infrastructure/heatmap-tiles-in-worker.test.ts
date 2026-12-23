// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { buildHeatmapLineIndex, mercator } from '../domain/terrain/heatmap-lines';
import {
	densityToRgba,
	lineTileDensity,
	prepareLineIndex,
	type HeatColours,
	type HeatmapTileRequest,
	type PreparedLineIndex
} from '../domain/terrain/heatmap-tiles';
import { openHeatmapTilesInWorker } from './heatmap-tiles-in-worker';

afterEach(() => vi.unstubAllGlobals());

const COLOURS: HeatColours = { low: [250, 150, 90], high: [200, 40, 0] };

/** Worker double running the real domain drawing, answering asynchronously. */
function stubTileWorker() {
	const posted: HeatmapTileRequest[] = [];
	const terminate = vi.fn();
	class FakeTileWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: (() => void) | null = null;
		prepared: PreparedLineIndex = prepareLineIndex({ bands: [] });
		colours = COLOURS;
		terminate() {
			terminate();
		}
		postMessage(message: HeatmapTileRequest) {
			posted.push(message);
			if (message.kind === 'index') this.prepared = prepareLineIndex(message.index);
			if (message.kind === 'colours') this.colours = message.colours;
			if (message.kind === 'tile') {
				const density = lineTileDensity(this.prepared, message.z, message.x, message.y);
				const pixels = density.some((v) => v > 0) ? densityToRgba(density, this.colours) : null;
				queueMicrotask(() =>
					this.onmessage?.(new MessageEvent('message', { data: { id: message.id, pixels } }))
				);
			}
		}
	}
	vi.stubGlobal('Worker', FakeTileWorker);
	return { posted, terminate };
}

const index = () => {
	const built = buildHeatmapLineIndex({ sport: 'ride' }, [
		Array.from({ length: 300 }, (_, i) => [50.85, 4.35 + i * 0.000114]).flat()
	]);
	if (!built.ok) throw Error(built.error);
	return built.value;
};

it('sends the colours and index once, then answers each tile with its own pixels', async () => {
	const { posted, terminate } = stubTileWorker();
	const opened = openHeatmapTilesInWorker(index(), COLOURS);
	if (!opened.ok) throw Error(opened.error);
	expect(posted.map((m) => m.kind)).toEqual(['colours', 'index']);
	const [x, y] = mercator(50.85, 4.36);
	const tx = Math.floor(x * 2 ** 14);
	const ty = Math.floor(y * 2 ** 14);
	const [drawn, empty] = await Promise.all([
		opened.value.tile(14, tx, ty),
		opened.value.tile(14, tx, ty + 5)
	]);
	expect(drawn).toHaveLength(256 * 256 * 4);
	expect(empty).toBeNull();
	opened.value.close();
	expect(terminate).toHaveBeenCalledOnce();
	expect(await opened.value.tile(14, tx, ty)).toBeNull();
});

it('ends open requests with null when the worker fails', async () => {
	class Failing {
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessage = null;
		onmessageerror = null;
		terminate() {}
		postMessage(message: HeatmapTileRequest) {
			if (message.kind === 'tile')
				queueMicrotask(() => this.onerror?.(new Event('error') as ErrorEvent));
		}
	}
	vi.stubGlobal('Worker', Failing);
	const opened = openHeatmapTilesInWorker(index(), COLOURS);
	if (!opened.ok) throw Error(opened.error);
	expect(await opened.value.tile(10, 1, 1)).toBeNull();
	// The dead worker stays closed: later requests resolve null instead of never settling.
	expect(await opened.value.tile(10, 1, 1)).toBeNull();
});

it('reports a worker that cannot start', () => {
	vi.stubGlobal(
		'Worker',
		class {
			constructor() {
				throw new Error('no workers');
			}
		}
	);
	expect(openHeatmapTilesInWorker(index(), COLOURS)).toEqual({
		ok: false,
		error: 'Cannot start the heatmap worker: Error: no workers'
	});
});
