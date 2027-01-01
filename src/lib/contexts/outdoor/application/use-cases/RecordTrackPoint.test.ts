// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { fakeTrackProcessor } from '../../domain/memory';
import { RecordTrackPoint, RECORD_BATCH_FIXES } from './RecordTrackPoint';

const fix = (second: number, speedMps: number | null = 5) => ({
	at: second * 1000,
	lat: 51,
	lng: 4 + second / 10000,
	elevation: 10 as number | null,
	accuracy: 5 as number | null,
	speedMps
});

it('buffers fixes until the batch cap and then appends processed points', async () => {
	const recorder = RecordTrackPoint({
		processor: fakeTrackProcessor(),
		sport: 'ride',
		batchSize: 3
	});
	expect(await recorder.record(fix(0))).toEqual(ok(null));
	expect(await recorder.record(fix(1))).toEqual(ok(null));
	const batch = await recorder.record(fix(2));
	expect(batch.ok && batch.value?.points).toHaveLength(3);
	expect(await recorder.record(fix(3))).toEqual(ok(null));
	// Three processed points joined the open segment; the live snapshot counts raw fixes.
	expect(recorder.live().fixes).toBe(4);
	expect(recorder.segments()).toHaveLength(1);
	expect(recorder.segments()[0].points).toHaveLength(3);
	// The open segment's points are exposed without the closed ones.
	expect(recorder.points()).toHaveLength(3);
});

it('flushes the buffered tail on demand before a segment closes', async () => {
	const recorder = RecordTrackPoint({
		processor: fakeTrackProcessor(),
		sport: 'ride',
		batchSize: 5
	});
	expect(await recorder.record(fix(0))).toEqual(ok(null));
	const flushed = await recorder.flush();
	expect(flushed.ok && flushed.value?.points).toHaveLength(1);
	// A second flush of an empty buffer reports nothing instead of reprocessing.
	expect(await recorder.flush()).toEqual(ok(null));
});

it('closes the open segment on demand and opens a new one for later points', async () => {
	const recorder = RecordTrackPoint({
		processor: fakeTrackProcessor(),
		sport: 'ride',
		batchSize: 2
	});
	await recorder.record(fix(0));
	await recorder.record(fix(1));
	recorder.closeSegment();
	expect(recorder.segments()).toHaveLength(1);
	await recorder.record(fix(2));
	await recorder.record(fix(3));
	expect(recorder.segments()).toHaveLength(2);
	// The way travelled during the pause is unknown, so no metre joins the two.
	expect(recorder.segments()[1].points[0].split).toBe(true);
	// Closing without an open segment is a no-op.
	recorder.closeSegment();
	expect(recorder.segments()).toHaveLength(2);
});

it('splits the segment at a marked teleport and reports the live rollup', async () => {
	const recorder = RecordTrackPoint({
		processor: fakeTrackProcessor(),
		sport: 'ride',
		batchSize: 2
	});
	await recorder.record(fix(0));
	await recorder.record(fix(1));
	// A 500 km jump followed by a consistent displaced fix: the processor re-anchors.
	await recorder.record({ ...fix(2), lat: 55.5 });
	await recorder.record({ ...fix(3), lat: 55.5001 });
	expect(recorder.segments()).toHaveLength(2);
	// The rollup restarted with the new segment after the teleport split.
	expect(recorder.live().rollup.distance).toBe(0);
	expect(recorder.live().position).toMatchObject({ lat: 55.5001 });
});

it('keeps the recorded batch size at the documented default', () => {
	expect(RECORD_BATCH_FIXES).toBe(5);
});

it('drops and counts a batch that failed for a data reason', async () => {
	let fail = true;
	const recorder = RecordTrackPoint({
		processor: {
			process: async () =>
				fail
					? err('Invalid or out-of-order GPS fix.')
					: ok({ points: [], rollup: { distance: 0, elevationGain: 0, movingTime: 0 } })
		},
		sport: 'ride',
		batchSize: 1
	});
	expect(await recorder.record(fix(0))).toEqual(err('Invalid or out-of-order GPS fix.'));
	// The doomed batch is dropped and counted, not re-buffered for an endless retry.
	expect(recorder.live().dropped).toBe(1);
	expect(await recorder.flush()).toEqual(ok(null));
	fail = false;
	expect((await recorder.record(fix(1))).ok).toBe(true);
	expect(recorder.live().dropped).toBe(1);
	expect(recorder.live().fixes).toBe(2);
});

it('stops buffering once the processor reports a transport failure', async () => {
	const recorder = RecordTrackPoint({
		processor: {
			failed: () => true,
			process: async () => err('The GPS worker failed. Stop and retry.')
		},
		sport: 'ride',
		batchSize: 1
	});
	expect(await recorder.record(fix(0))).toEqual(err('The GPS worker failed. Stop and retry.'));
	// The poisoned processor never recovers in this session: later fixes are counted as
	// dropped instead of growing a buffer that can never flush.
	expect(await recorder.record(fix(1))).toEqual(ok(null));
	expect(recorder.live().fixes).toBe(2);
	expect(recorder.live().dropped).toBe(2);
	expect(await recorder.flush()).toEqual(ok(null));
	expect(recorder.segments()).toEqual([]);
});
