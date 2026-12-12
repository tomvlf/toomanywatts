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
	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(await repository.save({ ...session, recordingId: 'recording-2' })).toEqual(
		err('Ride session ride-1 already exists with different details.')
	);
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', session.id)).toEqual(session);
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
