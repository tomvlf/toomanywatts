// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { withTrainingDB } from '../db';
import { rideCheckpointStore } from './ride-checkpoints.idb';

afterEach(async () => deleteDB('tmw'));

const slice = (sessionId: string, seq: number) => ({
	id: `${sessionId}/${String(seq).padStart(6, '0')}`,
	sessionId,
	seq,
	savedAt: seq * 60_000,
	session: { id: sessionId, recordingId: `rec-${sessionId}`, mode: 'indoor' as const },
	started: 0,
	simulated: false,
	thresholds: {},
	samples: [{ at: seq, power: 100, cadence: null, hr: null, speedMps: null, grade: null }],
	points: []
});

it('lists slices in ride order and forgets one ride without touching another', async () => {
	const store = rideCheckpointStore();
	for (const row of [slice('b', 0), slice('a', 1), slice('a', 0), slice('ab', 0)])
		expect(await store.append(row)).toEqual({ ok: true, value: undefined });
	const listed = await store.list();
	expect(listed.ok && listed.value.slices.map((row) => row.id)).toEqual([
		'a/000000',
		'a/000001',
		'ab/000000',
		'b/000000'
	]);
	expect((await store.forget('a')).ok).toBe(true);
	const left = await store.list();
	expect(left.ok && left.value.slices.map((row) => row.id)).toEqual(['ab/000000', 'b/000000']);
});

it('refuses to overwrite a slice and counts an unreadable one beside the readable', async () => {
	const store = rideCheckpointStore();
	expect((await store.append(slice('a', 0))).ok).toBe(true);
	expect((await store.append(slice('a', 0))).ok).toBe(false);
	await withTrainingDB(async (db) => {
		await db.put('riding.checkpoints', { ...slice('c', 0), samples: 'broken' } as never);
	});
	expect(await store.list()).toEqual({
		ok: true,
		value: { slices: [slice('a', 0)], unreadable: 1 }
	});
});
