// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { rideSessionRepository } from './ride-session.idb';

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
