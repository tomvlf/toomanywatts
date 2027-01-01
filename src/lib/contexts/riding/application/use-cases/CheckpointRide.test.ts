// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../devices/domain/memory';
import type { Observation } from '../../../analysis/application/dto';
import type { TrackPoint } from '../../../outdoor/application/dto';
import { memoryCheckpointStore, memoryLiveRides } from '../../domain/memory';
import { readInterruptedRides } from '../queries/interrupted-rides';
import { CheckpointRide, CHECKPOINT_INTERVAL_MS } from './CheckpointRide';

const header = {
	session: { id: 'ride-1', recordingId: 'rec-1', sport: 'ride', mode: 'indoor' as const },
	started: 0,
	simulated: false,
	thresholds: { ftp: 250 }
};
const sample = (at: number): Observation => ({
	at,
	power: 200,
	cadence: 90,
	hr: null,
	speedMps: null,
	grade: null
});

function setup() {
	const clock = manualClock();
	const store = memoryCheckpointStore<Observation, TrackPoint>();
	const buffers = { samples: [] as Observation[], points: [] as TrackPoint[] };
	const reports: string[] = [];
	const checkpoints = CheckpointRide(store, clock, header, buffers, (message) =>
		reports.push(message)
	);
	/** Record one second and let the checkpointer see the tick. */
	const second = async () => {
		await clock.advance(1000);
		buffers.samples.push(sample(clock.now()));
		checkpoints.tick();
		await Promise.resolve();
	};
	return { clock, store, buffers, reports, checkpoints, second };
}

describe('CheckpointRide', () => {
	it('writes about once a minute, each slice holding only the new seconds', async () => {
		const { store, second, checkpoints } = setup();
		for (let index = 0; index < 59; index++) await second();
		expect(store.rows.size).toBe(0);
		await second();
		await checkpoints.flush();
		for (let index = 0; index < CHECKPOINT_INTERVAL_MS / 1000; index++) await second();
		await checkpoints.flush();
		const rows = [...store.rows.values()];
		expect(rows.map((row) => row.id)).toEqual(['ride-1/000000', 'ride-1/000001']);
		expect(rows.map((row) => row.samples.length)).toEqual([60, 60]);
		expect(rows[0]).toMatchObject({ sessionId: 'ride-1', seq: 0, thresholds: { ftp: 250 } });
	});

	it('recovers the same samples after a reload, unless that ride is still live', async () => {
		const { store, buffers, second, checkpoints } = setup();
		for (let index = 0; index < 75; index++) await second();
		await checkpoints.flush();
		// A reload drops every in-memory buffer; only the store survives.
		const live = memoryLiveRides();
		const release = live.claim('ride-1');
		expect(await readInterruptedRides(store, live, () => {})()).toEqual({ ok: true, value: [] });
		release();
		const recovered = await readInterruptedRides(store, live, () => {})();
		expect(recovered.ok && recovered.value).toHaveLength(1);
		const [ride] = recovered.ok ? recovered.value : [];
		expect(ride.samples).toEqual(buffers.samples);
		expect(ride).toMatchObject({ session: header.session, started: 0, simulated: false });
		expect(ride.thresholds).toEqual({ ftp: 250 });
	});

	it('forgets the ride after a pending write, and writes nothing afterwards', async () => {
		const { store, second, checkpoints } = setup();
		for (let index = 0; index < 30; index++) await second();
		const flushed = checkpoints.flush();
		const forgotten = checkpoints.forget();
		await Promise.all([flushed, forgotten]);
		expect(store.rows.size).toBe(0);
		for (let index = 0; index < 90; index++) await second();
		await checkpoints.flush();
		expect(store.rows.size).toBe(0);
	});

	it('reports a refused write once, keeps the seconds and writes them on the next try', async () => {
		const { store, reports, second, checkpoints } = setup();
		store.fail = 'Quota exceeded.';
		for (let index = 0; index < 130; index++) await second();
		await checkpoints.flush();
		expect(reports).toEqual(['Cannot keep a recovery copy of this ride: Quota exceeded.']);
		store.fail = null;
		await checkpoints.flush();
		expect([...store.rows.values()].flatMap((row) => row.samples)).toHaveLength(130);
	});

	it('never writes an empty slice', async () => {
		const { store, clock, checkpoints } = setup();
		await clock.advance(CHECKPOINT_INTERVAL_MS * 2);
		checkpoints.tick();
		await checkpoints.flush();
		expect(store.rows.size).toBe(0);
	});
});
