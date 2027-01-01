// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { memoryImportedActivityStore, type ImportedBundle } from './dto';

const start = Date.parse('2026-01-01T10:00:00Z');

const bundle = (
	id: string,
	recording: Partial<ImportedBundle['recording']> = {},
	trackId?: string
): ImportedBundle => ({
	recording: { id, recordedAt: start, sport: 'ride', ...recording },
	...(trackId
		? { track: { id: trackId, sport: 'ride', startedAt: start, status: 'saved', segments: [] } }
		: {})
});

describe('memoryImportedActivityStore', () => {
	it('reports fixed identities plus every dated saved recording', async () => {
		const store = memoryImportedActivityStore([{ startedAt: 1, sport: 'run' }]);
		await store.saveAll([
			bundle('r1', { sport: 'run' }),
			bundle('r2', { sport: undefined }),
			bundle('r3', { recordedAt: null })
		]);
		expect(await store.identities()).toEqual({
			ok: true,
			value: [
				{ startedAt: 1, sport: 'run' },
				{ startedAt: start, sport: 'run' },
				{ startedAt: start, sport: 'ride' }
			]
		});
	});

	it('rejects a batch whose recording or track ID is already stored, saving none of it', async () => {
		const store = memoryImportedActivityStore();
		expect((await store.saveAll([bundle('r1', {}, 't1')])).ok).toBe(true);
		const clash = await store.saveAll([bundle('r2'), bundle('r3', {}, 't1')]);
		expect(clash).toEqual({
			ok: false,
			error: 'Importing activities failed. An ID is already stored.'
		});
		expect(store.saved.map(({ recording }) => recording.id)).toEqual(['r1']);
	});

	it('rejects a batch that repeats an ID within itself', async () => {
		const store = memoryImportedActivityStore();
		const repeated = await store.saveAll([bundle('r1'), bundle('r1')]);
		expect(repeated.ok).toBe(false);
		expect(store.saved).toEqual([]);
	});
	it('completes the missing name and kind of saved and earlier activities, once each', async () => {
		const store = memoryImportedActivityStore([{ startedAt: 1, sport: 'run' }]);
		await store.saveAll([
			bundle('r1'),
			bundle('r2', { recordedAt: start + 1, name: 'Kept', kind: 'road' }),
			bundle('r3', { recordedAt: null })
		]);
		const details = [
			{ startedAt: start, sport: 'ride', name: 'Morning loop', kind: 'gravel' },
			{ startedAt: start + 1, sport: 'ride', name: 'Kept', kind: 'road' },
			{ startedAt: 1, sport: 'run', name: 'Track session' }
		] as const;
		expect(await store.completeEarlier(details)).toEqual({ ok: true, value: 2 });
		expect(store.saved[0].recording).toMatchObject({ name: 'Morning loop', kind: 'gravel' });
		expect(store.saved[1].recording).toMatchObject({ name: 'Kept', kind: 'road' });
		expect(store.completed).toEqual([details[2]]);
		expect(await store.completeEarlier(details)).toEqual({ ok: true, value: 0 });
	});

	it('replaces a matching typed swim instead of keeping both rows', async () => {
		const store = memoryImportedActivityStore();
		await store.saveAll([
			bundle('typed', {
				typed: true,
				sport: 'swim',
				planId: 'plan-1',
				plannedSessionId: 'session-1',
				sessionRpe: 6,
				swim: { poolLength: 25, lengths: [], distanceM: 2000, durationSeconds: 1200 }
			})
		]);
		expect(await store.identities()).toEqual(ok([]));
		await store.saveAll([
			bundle('watch', {
				sport: 'swim',
				recordedAt: start + 3_600_000,
				swim: { poolLength: 25, lengths: [], distanceM: 2100, durationSeconds: 1100 }
			})
		]);
		expect(store.saved.map(({ recording }) => recording.id)).toEqual(['watch']);
		expect(store.saved[0].recording).toMatchObject({
			planId: 'plan-1',
			plannedSessionId: 'session-1',
			sessionRpe: 6
		});
	});
});
