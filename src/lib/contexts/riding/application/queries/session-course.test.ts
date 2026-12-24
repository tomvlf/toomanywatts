// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryRideSessionRepository } from '../../domain/memory';
import { readSessionCourse } from './session-course';

it('reads the course a ride followed, and null for a ride without one or an import', async () => {
	const sessions = new MemoryRideSessionRepository();
	await sessions.save({
		id: 's1',
		recordingId: 'r1',
		mode: 'indoor',
		course: { kind: 'route', id: 'route-1' }
	});
	await sessions.save({ id: 's2', recordingId: 'r2', mode: 'indoor' });
	const read = readSessionCourse(sessions);
	expect(await read('r1')).toEqual(ok({ kind: 'route', id: 'route-1' }));
	expect(await read('r2')).toEqual(ok(null));
	expect(await read('imported')).toEqual(ok(null));
});

it('reports unreadable storage instead of an empty result', async () => {
	const read = readSessionCourse({
		forRecording: async () => err('Storage is unavailable.'),
		withWorkout: async () => ok([]),
		workoutSessions: async () => ok([])
	});
	expect(await read('r1')).toEqual(err('Storage is unavailable.'));
});

it('reports a reader that throws instead of an empty result', async () => {
	const read = readSessionCourse({
		forRecording: async () => {
			throw new Error('IndexedDB closed');
		},
		withWorkout: async () => ok([]),
		workoutSessions: async () => ok([])
	});
	const result = await read('r1');
	expect(result.ok).toBe(false);
	if (!result.ok) expect(result.error).toContain('Cannot read the course of this ride:');
});
