// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryCheckpointStore, memoryScreenWake } from './memory';
import type { RideSession } from './model';
import type { RideCheckpoint } from './ports';

const slice = (sessionId: string, seq: number): RideCheckpoint =>
	({
		id: `${sessionId}/${String(seq).padStart(6, '0')}`,
		sessionId,
		seq,
		savedAt: seq,
		session: { id: sessionId } as RideSession,
		started: 0,
		simulated: false,
		thresholds: {},
		samples: [],
		points: []
	}) as RideCheckpoint;

describe('memoryScreenWake', () => {
	it('counts one release per hold, however often the hold is released', async () => {
		const wake = memoryScreenWake();
		const hold = await wake.hold(() => {});
		expect(hold.ok).toBe(true);
		if (!hold.ok) return;
		hold.value.release();
		hold.value.release();
		expect(wake).toMatchObject({ held: 1, released: 1 });
	});

	it('refuses a hold with the given reason and counts nothing', async () => {
		const wake = memoryScreenWake();
		wake.refuse = 'Wake lock not allowed.';
		const hold = await wake.hold(() => {});
		expect(hold.ok).toBe(false);
		if (!hold.ok) expect(hold.error).toBe('Wake lock not allowed.');
		expect(wake.held).toBe(0);
	});
});

describe('memoryCheckpointStore', () => {
	it('forgets only the slices of the given ride', async () => {
		const store = memoryCheckpointStore();
		for (const row of [slice('a', 0), slice('b', 0), slice('a', 1)]) await store.append(row);
		expect((await store.forget('a')).ok).toBe(true);
		const left = await store.list();
		expect(left.ok && left.value.slices.map((row) => row.id)).toEqual(['b/000000']);
	});
});
