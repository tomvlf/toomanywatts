// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import type { ClimbCatalogEntry } from '$lib/formats/climb-catalog';
import type { TerrainPoint } from '../domain/terrain/climbs';
import { matchNamedClimbs } from '../domain/terrain/namedClimbs';
import { namedClimbsInWorker } from './named-climbs-in-worker';
import type { WorkerLike } from './kept-worker';

const climb: ClimbCatalogEntry = {
	id: 'osm:test',
	name: 'Test',
	aliases: [],
	country: 'BE',
	checkpoints: [
		{ lat: 0, lng: 0 },
		{ lat: 0.009, lng: 0 }
	],
	lengthM: 1000,
	source: 'osm',
	licence: 'ODbL-1.0'
};

describe('named-climb worker adapter', () => {
	it('syncs catalog geometry and runs matching off the main thread', async () => {
		const spawn = vi.fn(() => {
			const geometry = new Map<
				string,
				{ id: string; checkpoints: typeof climb.checkpoints; lengthM: number }
			>();
			const worker: WorkerLike = {
				onmessage: null,
				onerror: null,
				onmessageerror: null,
				postMessage(message) {
					const data = message as
						| {
								kind: 'named-sync';
								add: { id: string; checkpoints: typeof climb.checkpoints; lengthM: number }[];
								remove: string[];
						  }
						| { kind: 'match-named'; points: TerrainPoint[] };
					if (data.kind === 'named-sync') {
						for (const id of data.remove) geometry.delete(id);
						for (const item of data.add) geometry.set(item.id, item);
						return;
					}
					queueMicrotask(() =>
						worker.onmessage?.(
							new MessageEvent('message', {
								data: {
									ok: true,
									value: matchNamedClimbs(data.points, [...geometry.values()])
								}
							})
						)
					);
				},
				terminate: vi.fn()
			};
			return worker;
		});
		const compute = namedClimbsInWorker({ spawn });
		const points: TerrainPoint[] = Array.from({ length: 101 }, (_, i) => ({
			lat: i * 0.00009,
			lng: 0,
			elevation: i * 1
		}));
		const result = await compute(points, [climb]);
		expect(result.ok).toBe(true);
		expect(spawn).toHaveBeenCalledOnce();
	});

	it('sends an entry again when it changed under the same ID, and nothing unchanged', async () => {
		const posted: { kind: string; add?: { id: string }[] }[] = [];
		const spawn = () => {
			const worker: WorkerLike = {
				onmessage: null,
				onerror: null,
				onmessageerror: null,
				postMessage(message) {
					const data = message as { kind: string; add?: { id: string }[] };
					posted.push(data);
					if (data.kind === 'match-named')
						queueMicrotask(() =>
							worker.onmessage?.(new MessageEvent('message', { data: { ok: true, value: [] } }))
						);
				},
				terminate: vi.fn()
			};
			return worker;
		};
		const compute = namedClimbsInWorker({ spawn });
		const synced = () =>
			posted
				.filter((message) => message.kind === 'named-sync')
				.flatMap((message) => message.add ?? []);
		await compute([], [climb]);
		await compute([], [climb]);
		expect(synced().map(({ id }) => id)).toEqual(['osm:test']);
		await compute(
			[],
			[
				{
					...climb,
					checkpoints: [
						{ lat: 1, lng: 1 },
						{ lat: 1.009, lng: 1 }
					]
				}
			]
		);
		expect(synced().map(({ id }) => id)).toEqual(['osm:test', 'osm:test']);
	});
});
