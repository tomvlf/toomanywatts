// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryRideSessionRepository } from '../../domain/memory';
import { readSessionWorkout, readWorkoutRides, readWorkoutSessions } from './session-workout';

const workout = {
	workoutId: 'library:x',
	ftp: 200,
	laps: [{ index: 0, startedAt: 0, seconds: 2, extendedBy: 0, status: 'completed' as const }],
	intensity: [{ at: 0, bias: 100 }],
	targetWatts: [150, 150],
	steps: [0, 0]
};

it('finds the workout of the session that produced a recording', async () => {
	const sessions = new MemoryRideSessionRepository();
	await sessions.save({ id: 's1', recordingId: 'r1', mode: 'indoor', workout });
	await sessions.save({ id: 's2', recordingId: 'r2', mode: 'indoor' });
	const read = readSessionWorkout(sessions);
	expect(await read('r1')).toEqual({ ok: true, value: workout });
	expect(await read('r2')).toEqual({ ok: true, value: null });
	expect(await read('imported')).toEqual({ ok: true, value: null });
});

it('reports unreadable storage instead of an empty result', async () => {
	const sessions = new MemoryRideSessionRepository();
	vi.spyOn(sessions, 'forRecording').mockResolvedValueOnce({ ok: false, error: 'blocked' });
	expect(await readSessionWorkout(sessions)('r1')).toEqual({ ok: false, error: 'blocked' });
	vi.spyOn(sessions, 'forRecording').mockRejectedValueOnce(Error('closed'));
	expect(await readSessionWorkout(sessions)('r1')).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('lists the rides that ran a workout, and only those', async () => {
	const sessions = new MemoryRideSessionRepository();
	await sessions.save({ id: 's1', recordingId: 'r1', mode: 'indoor', workout });
	await sessions.save({ id: 's2', recordingId: 'r2', mode: 'indoor' });
	await sessions.save({
		id: 's3',
		recordingId: 'r3',
		mode: 'indoor',
		workout: { ...workout, workoutId: 'library:y' }
	});
	await sessions.save({ id: 's4', recordingId: 'r4', mode: 'indoor', workout });
	const read = readWorkoutRides(sessions);
	expect(await read('library:x')).toEqual({
		ok: true,
		value: [
			{ recordingId: 'r1', workout },
			{ recordingId: 'r4', workout }
		]
	});
	expect(await read('library:none')).toEqual({ ok: true, value: [] });
	vi.spyOn(sessions, 'withWorkout').mockRejectedValueOnce(Error('closed'));
	expect(await read('library:x')).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('pairs every recording with the workout it ran, and reports a closed store', async () => {
	const sessions = new MemoryRideSessionRepository();
	await sessions.save({ id: 's1', recordingId: 'r1', mode: 'indoor', workout });
	await sessions.save({ id: 's2', recordingId: 'r2', mode: 'indoor' });
	expect(await readWorkoutSessions(sessions)()).toEqual({
		ok: true,
		value: [{ recordingId: 'r1', workoutId: 'library:x' }]
	});
	vi.spyOn(sessions, 'workoutSessions').mockRejectedValueOnce(Error('closed'));
	expect(await readWorkoutSessions(sessions)()).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});
