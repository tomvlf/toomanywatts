// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import { gzipSync } from 'node:zlib';
import {
	encodeClimbGround,
	encodeClimbMap,
	HEIGHT_POINTS,
	type MapClimb
} from '$lib/formats/climb-map';
import type { Result } from '$lib/shared-kernel/types';
import type { AtlasGround, CatalogClimb } from '../../domain/terrain/atlas';
import type { AtlasMessage } from './climb-atlas.codec.worker';

/** Fresh module state per test: the worker answers through the stubbed `self`. */
async function loadWorker() {
	vi.resetModules();
	await import('./climb-atlas.codec.worker');
}

type Replies = { postMessage: ReturnType<typeof vi.fn> };

const bytes = (value: unknown, gzip = false): ArrayBuffer => {
	const json = new TextEncoder().encode(JSON.stringify(value));
	if (!gzip) return json.buffer;
	// A Buffer may share a pooled ArrayBuffer; slice out exactly our bytes.
	const zipped = gzipSync(json);
	return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength);
};

async function ask(data: AtlasMessage): Promise<Result<unknown>> {
	await loadWorker();
	const scope = self as unknown as Replies & {
		onmessage: (event: MessageEvent<AtlasMessage>) => Promise<void>;
	};
	scope.postMessage.mockClear();
	await scope.onmessage(new MessageEvent('message', { data }));
	expect(scope.postMessage).toHaveBeenCalledOnce();
	return scope.postMessage.mock.calls[0][0] as Result<unknown>;
}

beforeEach(() => {
	vi.stubGlobal('self', { postMessage: vi.fn() });
});

const climb: MapClimb = {
	id: 'ventoux',
	name: 'Mont Ventoux',
	side: 'from Bédoin',
	aliases: [],
	lengthM: 21_500,
	gainM: 1610,
	gainSampled: false,
	maxGrade: 12,
	category: 'HC',
	heights: Array.from({ length: HEIGHT_POINTS }, (_, i) => 3000 + i * 10),
	road: [
		{ lat: 44.09, lng: 5.29 },
		{ lat: 44.13, lng: 5.27 }
	]
};

it('unpacks a plain climbs file and prepares each climb', async () => {
	const reply = await ask({ kind: 'climbs', bytes: bytes(encodeClimbMap([climb])) });
	expect(reply.ok).toBe(true);
	const [made] = (reply as { value: CatalogClimb[] }).value;
	expect(made.name).toBe('Mont Ventoux');
	// "HC" stays, a number becomes "Cat n".
	expect(made.category).toBe('HC');
	expect(made.heights).toBeInstanceOf(Int16Array);
	expect(made.road).toBeInstanceOf(Float64Array);
});

it('unpacks a gzipped ground file onto the world square', async () => {
	const ground = encodeClimbGround({
		land: [[5.29, 44.09, 5.3, 44.09, 5.3, 44.1, 5.29, 44.1]],
		rivers: [[5.295, 44.095, 5.305, 44.105]],
		towns: [{ name: 'Bédoin', lat: 44.12, lng: 5.28, big: true }]
	});
	const reply = await ask({ kind: 'ground', bytes: bytes(ground, true) });
	expect(reply.ok).toBe(true);
	const made = (reply as { value: AtlasGround }).value;
	expect(made.land[0]).toBeInstanceOf(Float64Array);
	expect(made.land[0]).toHaveLength(8);
	expect(made.rivers[0]).toHaveLength(4);
	expect(made.towns[0].name).toBe('Bédoin');
	expect(made.towns[0].big).toBe(true);
	expect(typeof made.towns[0].x).toBe('number');
});

it('turns a numeric category into "Cat n" and derives a missing one', async () => {
	const numbered = { ...climb, category: '2' as const, heights: null };
	const reply = await ask({
		kind: 'climbs',
		bytes: bytes(encodeClimbMap([numbered, { ...numbered, id: 'x', category: null }]))
	});
	expect(reply.ok).toBe(true);
	const made = (reply as { value: CatalogClimb[] }).value;
	expect(made[0].category).toBe('Cat 2');
	// A null published category is derived from the grade in shapeClimb.
	expect(made[1].category).toBe('HC');
	expect(made[0].heights).toBeNull();
});

it('refuses a file of the wrong shape and reports an unreadable one', async () => {
	const wrong = await ask({ kind: 'climbs', bytes: bytes({ format: 2, climbs: [] }) });
	expect(wrong.ok).toBe(false);
	if (!wrong.ok) expect(wrong.error).toContain('The climb map is invalid');
	// A gzip header with a corrupt stream fails inside unpack and is reported.
	const corrupt = new Uint8Array([0x1f, 0x8b, 1, 2, 3]).buffer;
	const broken = await ask({ kind: 'ground', bytes: corrupt });
	expect(broken.ok).toBe(false);
	if (!broken.ok) expect(broken.error).toContain('The climb file cannot be read');
});
