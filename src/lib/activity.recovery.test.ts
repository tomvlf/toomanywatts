// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { deleteDB } from 'idb';
import { manualClock } from './contexts/devices/domain/memory';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { CheckpointRide } from './contexts/riding/application/use-cases/CheckpointRide';
import { rideCheckpointStore } from './contexts/persistence/infrastructure/repositories/ride-checkpoints.idb';
import { recordingRepository } from './contexts/persistence/infrastructure/repositories/training';
import { recordingSamplesReader } from './contexts/persistence/infrastructure/repositories/analysis-jobs.idb';
import { bus } from './composition';
import { withTrainingDB } from './contexts/persistence/infrastructure/db';
import { discardInterruptedRide, interruptedRides, saveInterruptedRide } from './activity';

// Node has no module workers: run the same pure analysis inline.
vi.mock('./contexts/analysis/infrastructure/performance-in-worker', async () => {
	const { computePerformance } = await import('./contexts/analysis/domain/performance/compute');
	return {
		performanceInWorker: async (input: Parameters<typeof computePerformance>[0]) =>
			computePerformance(structuredClone(input))
	};
});

afterEach(async () => deleteDB('tmw'));

/** Record a ride for some seconds with recovery copies, then drop every in-memory buffer. */
async function rideThenCrash(
	id: string,
	seconds: number,
	session: { mode: 'indoor' | 'outdoor'; trackId?: string } = { mode: 'indoor' }
) {
	const clock = manualClock();
	const active = StartSession({ id, recordingId: `rec-${id}`, sport: 'ride', ...session }, clock);
	if (!active.ok) throw Error(active.error);
	const checkpoints = CheckpointRide(
		rideCheckpointStore(),
		clock,
		{
			session: active.value.session,
			started: active.value.started,
			simulated: true,
			thresholds: { ftp: 200 }
		},
		active.value,
		(message) => {
			throw Error(message);
		}
	);
	for (let second = 0; second < seconds; second++) {
		await clock.advance(1000);
		active.value.receive({ at: clock.now(), power: 180, cadence: 85, speed: null, hr: null });
		active.value.tick();
		checkpoints.tick();
	}
	await checkpoints.flush();
	return structuredClone(active.value.samples);
}

it('recovers the seconds of a killed tab and saves them as the ride', async () => {
	const recorded = await rideThenCrash('ride-1', 75);
	const found = await interruptedRides();
	if (!found.ok) throw Error(found.error);
	expect(found.value).toHaveLength(1);
	expect(found.value[0].samples).toEqual(recorded);

	expect(await saveInterruptedRide(found.value[0])).toEqual({ ok: true, value: 'rec-ride-1' });
	expect(await recordingRepository().get('rec-ride-1')).toMatchObject({
		simulated: true,
		thresholds: { ftp: 200 }
	});
	const samples = await recordingSamplesReader().get('rec-ride-1');
	expect(samples.ok && samples.value).toEqual(recorded);
	// Saved rides are no longer offered.
	expect(await interruptedRides()).toEqual({ ok: true, value: [] });
});

it('drops a discarded ride for good', async () => {
	await rideThenCrash('ride-2', 5);
	expect(await discardInterruptedRide('ride-2')).toEqual({ ok: true, value: undefined });
	expect(await interruptedRides()).toEqual({ ok: true, value: [] });
});

it('recovers an outdoor ride that never received a GPS fix and saves it without a track', async () => {
	await rideThenCrash('ride-gps-less', 10, { mode: 'outdoor', trackId: 'track-gps-less' });
	const found = await interruptedRides();
	if (!found.ok) throw Error(found.error);
	expect(found.value).toHaveLength(1);
	// The recovery copy kept the session's trackId but no processed fix.
	expect(found.value[0].session.trackId).toBe('track-gps-less');
	expect(found.value[0].points).toHaveLength(0);

	expect(await saveInterruptedRide(found.value[0])).toEqual({
		ok: true,
		value: 'rec-ride-gps-less'
	});
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', 'ride-gps-less')).not.toHaveProperty('trackId');
		expect(await db.get('analysis.recordings', 'rec-ride-gps-less')).not.toHaveProperty('trackId');
		expect(await db.getAll('outdoor.tracks')).toEqual([]);
	});
	// Saved rides are no longer offered.
	expect(await interruptedRides()).toEqual({ ok: true, value: [] });
});

it('still offers the readable part of a ride when one slice is damaged', async () => {
	const recorded = await rideThenCrash('ride-3', 75);
	await withTrainingDB((db) =>
		db.put('riding.checkpoints', { id: 'ride-4/000000', sessionId: 'ride-4' } as never)
	);
	const reported: string[] = [];
	const stop = bus.on('BackgroundTaskFailed', ({ message }) => void reported.push(message));
	const found = await interruptedRides();
	stop();
	expect(found.ok && found.value.map((ride) => ride.samples)).toEqual([recorded]);
	expect(reported).toEqual(['Part of an unsaved ride is unreadable and was left out.']);
});
