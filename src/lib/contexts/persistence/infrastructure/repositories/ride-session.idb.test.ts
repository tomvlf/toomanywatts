// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { rideSessionReader, rideSessionRepository } from './ride-session.idb';

afterEach(async () => deleteDB('tmw'));

it('stores a ride session once and rejects conflicting reuse of its ID', async () => {
	const session = {
		id: 'ride-1',
		recordingId: 'recording-1',
		mode: 'outdoor' as const,
		planId: 'plan-1',
		plannedSessionId: 'session-1'
	};
	const repository = rideSessionRepository();

	expect(await repository.save(session)).toEqual(ok(undefined));
	expect((await repository.save({ ...session, sport: 'run' })).ok).toBe(false);
	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(await repository.save({ ...session, recordingId: 'recording-2' })).toEqual(
		err('Ride session ride-1 already exists with different details.')
	);
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', session.id)).toEqual(session);
	});
});

it('commits a recording and track with its session or rolls back all new rows', async () => {
	const session = {
		id: 'run',
		recordingId: 'recording',
		trackId: 'track',
		mode: 'outdoor' as const,
		sport: 'run'
	};
	const track = { id: 'track', sport: 'run', startedAt: 0, status: 'saved' as const, segments: [] };
	const recording = { id: 'recording', sport: 'run', trackId: 'track' };
	const repo = rideSessionRepository({ track, recording });
	expect(await repo.save(session)).toEqual(ok(undefined));
	expect(await repo.save(session)).toEqual(ok(undefined));
	const conflict = rideSessionRepository({ track, recording: { ...recording, id: 'next' } });
	expect((await conflict.save({ ...session, id: 'second', recordingId: 'next' })).ok).toBe(false);
	await withTrainingDB(async (db) => {
		expect(await db.getAll('analysis.recordings')).toEqual([recording]);
		expect(await db.getAll('outdoor.tracks')).toEqual([track]);
		expect(await db.getAll('riding.sessions')).toEqual([session]);
	});
});

it('does not treat an older incomplete session row as a successful retry', async () => {
	const session = {
		id: 'ride-legacy',
		recordingId: 'recording-legacy',
		mode: 'indoor' as const
	};
	await withTrainingDB((db) => db.put('riding.sessions', { id: session.id }));

	expect(await rideSessionRepository().save(session)).toEqual(
		err('Ride session ride-legacy already exists with different details.')
	);
});

it('stores the workout record with the session and compares it on retry', async () => {
	const session = {
		id: 'ride-workout',
		recordingId: 'recording-workout',
		mode: 'indoor' as const,
		workout: {
			workoutId: 'library:x',
			ftp: 200,
			laps: [{ index: 0, startedAt: 0, seconds: 30, extendedBy: 60, status: 'completed' as const }],
			intensity: [
				{ at: 0, bias: 100 },
				{ at: 12, bias: 95 }
			],
			targetWatts: [150, 150, null]
		}
	};
	const repository = rideSessionRepository();
	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(
		(await repository.save({ ...session, workout: { ...session.workout, targetWatts: [150] } })).ok
	).toBe(false);
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', session.id)).toEqual(session);
	});
});

it('finds the session of a recording through its index, null for none', async () => {
	const workout = {
		workoutId: 'library:x',
		ftp: 200,
		laps: [],
		intensity: [{ at: 0, bias: 100 }],
		targetWatts: [150],
		steps: [0]
	};
	const repository = rideSessionRepository();
	expect((await repository.save({ id: 's1', recordingId: 'r1', mode: 'indoor', workout })).ok).toBe(
		true
	);
	expect((await repository.save({ id: 's2', recordingId: 'r2', mode: 'outdoor' })).ok).toBe(true);
	const reader = rideSessionReader();
	expect(await reader.forRecording('r1')).toEqual(
		ok({ id: 's1', recordingId: 'r1', mode: 'indoor', workout })
	);
	expect(await reader.forRecording('r2')).toMatchObject({ ok: true, value: { id: 's2' } });
	expect(await reader.forRecording('imported')).toEqual(ok(null));
	expect((await repository.save({ id: 's3', recordingId: 'r3', mode: 'indoor', workout })).ok).toBe(
		true
	);
	const rides = await reader.withWorkout('library:x');
	expect(rides.ok && rides.value.map((row) => row.recordingId).sort()).toEqual(['r1', 'r3']);
	expect(await reader.withWorkout('library:none')).toEqual(ok([]));
});

it('lists which recording ran which workout, without rides that ran none', async () => {
	const workout = {
		ftp: 200,
		laps: [{ index: 0, startedAt: 0, seconds: 1, extendedBy: 0, status: 'completed' as const }],
		intensity: [{ at: 0, bias: 100 }],
		targetWatts: [100],
		steps: [0]
	};
	const ride = (id: string, workoutId?: string) => ({
		id,
		recordingId: `recording-${id}`,
		mode: 'indoor' as const,
		...(workoutId && { workout: { ...workout, workoutId } })
	});
	for (const session of [ride('1', 'library:b'), ride('2'), ride('3', 'library:a')])
		expect(await rideSessionRepository().save(session)).toEqual(ok(undefined));

	expect(await rideSessionReader().workoutSessions()).toEqual(
		ok([
			{ recordingId: 'recording-3', workoutId: 'library:a' },
			{ recordingId: 'recording-1', workoutId: 'library:b' }
		])
	);
});
