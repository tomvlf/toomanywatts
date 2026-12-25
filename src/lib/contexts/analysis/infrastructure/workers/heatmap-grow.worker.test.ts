// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { GrowReply, GrowRequest } from '../../domain/terrain/heatmap-grow';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

const frame = {
	left: 0,
	top: 0,
	scale: 1024,
	width: 8,
	height: 4,
	density: 1,
	known: 1,
	shown: 1
};

it('answers a frame with a picture of the roads, and says why when it cannot', async () => {
	const replies: GrowReply[] = [];
	const scope = {
		onmessage: null as ((event: { data: GrowRequest }) => Promise<void>) | null,
		postMessage: (message: GrowReply) => replies.push(message)
	};
	vi.stubGlobal('self', scope);
	vi.stubGlobal(
		'ImageData',
		class {
			constructor(
				readonly data: Uint8ClampedArray,
				readonly width: number,
				readonly height: number
			) {}
		}
	);
	vi.stubGlobal('createImageBitmap', async (image: { data: Uint8ClampedArray }) => ({
		drawn: image.data.filter((v, i) => i % 4 === 3 && v === 255).length
	}));
	await import('./heatmap-grow.worker');
	const send = (data: GrowRequest) => scope.onmessage!({ data });
	await send({ kind: 'frame', id: 0, frame });
	expect(replies[0]).toEqual({
		id: 0,
		picture: { ok: false, error: 'Error: no roads to draw' }
	});
	await send({
		kind: 'roads',
		roads: {
			coords: Int32Array.of(1, 1, 6, 1).map((pixel) => pixel * 2 ** 20),
			starts: Uint32Array.of(0),
			fresh: Uint8Array.of(0),
			ends: Uint32Array.of(1),
			pieces: Uint32Array.of()
		},
		colours: { heat: [[9, 9, 9]], fresh: [1, 1, 1] }
	});
	await send({ kind: 'frame', id: 1, frame });
	expect(replies[1]).toEqual({ id: 1, picture: { ok: true, value: { drawn: 5 } } });
});
