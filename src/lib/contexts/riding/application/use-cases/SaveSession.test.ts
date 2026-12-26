// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryRideSessionRepository } from '../../domain/memory';
import { SaveSession, type SaveSessionInput } from './SaveSession';

const session: SaveSessionInput = {
	id: 'ride-1',
	recordingId: 'recording-1',
	mode: 'outdoor',
	trackId: 'track-1',
	planId: 'plan-1',
	plannedSessionId: 'session-1'
};

it('emits SessionSaved only after the ride is stored, preserving explicit plan association', async () => {
	const repository = new MemoryRideSessionRepository();
	const persist = repository.save.bind(repository);
	let persistedBeforeEvent = false;
	vi.spyOn(repository, 'save').mockImplementation(async (value) => {
		const result = await persist(value);
		persistedBeforeEvent = result.ok;
		return result;
	});
	const bus = new EventBus();
	const received = new Promise((resolve) => {
		bus.on('SessionSaved', (event) => {
			expect(persistedBeforeEvent).toBe(true);
			resolve(event);
		});
	});

	expect(await SaveSession(repository, bus)(session)).toEqual(ok(undefined));
	expect(await received).toEqual({
		id: 'recording-1',
		trackId: 'track-1',
		planId: 'plan-1',
		plannedSessionId: 'session-1'
	});
});

it('does not emit for invalid or failed saves and omits plan fields for unplanned rides', async () => {
	const repository = new MemoryRideSessionRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('SessionSaved', emitted);

	expect(await SaveSession(repository, bus)({ ...session, plannedSessionId: undefined })).toEqual(
		err('A planned ride must include both planId and plannedSessionId.')
	);
	expect(emitted).not.toHaveBeenCalled();

	const failure = SaveSession({ save: async () => err('storage unavailable') }, bus);
	expect(await failure({ ...session, planId: undefined, plannedSessionId: undefined })).toEqual(
		err('Cannot save ride session: storage unavailable')
	);
	expect(emitted).not.toHaveBeenCalled();

	expect(
		await SaveSession(
			repository,
			bus
		)({
			id: 'ride-2',
			recordingId: 'recording-2',
			mode: 'indoor'
		})
	).toEqual(ok(undefined));
	expect(emitted).toHaveBeenCalledWith({ id: 'recording-2' });
});

it('rejects blank identifiers before calling the repository', async () => {
	const repository = { save: vi.fn(async () => ok(undefined)) };
	const save = SaveSession(repository, new EventBus());
	const invalidSessions: readonly [SaveSessionInput, string][] = [
		[{ ...session, id: ' ' }, 'Ride session ID is required.'],
		[{ ...session, recordingId: ' ' }, 'Saved recording ID is required.'],
		[{ ...session, planId: ' ' }, 'Plan ID must not be empty.'],
		[{ ...session, plannedSessionId: ' ' }, 'Planned session ID must not be empty.'],
		[{ ...session, trackId: ' ' }, 'Track ID must not be empty.']
	];

	for (const [invalid, message] of invalidSessions) {
		expect(await save(invalid)).toEqual(err(message));
	}
	expect(repository.save).not.toHaveBeenCalled();
});

it('can retry an identical save and rejects conflicting session data', async () => {
	const repository = new MemoryRideSessionRepository();

	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(await repository.save(session)).toEqual(ok(undefined));
	expect(await repository.save({ ...session, recordingId: 'different-recording' })).toEqual(
		err('Ride session ride-1 already exists with different details.')
	);
});

const workout = {
	workoutId: 'library:x',
	ftp: 200,
	laps: [{ index: 0, startedAt: 0, seconds: 30, extendedBy: 0, status: 'completed' as const }],
	intensity: [{ at: 0, bias: 100 }],
	targetWatts: [150, null]
};
const indoor: SaveSessionInput = { id: 'ride-w', recordingId: 'recording-w', mode: 'indoor' };

it('stores the workout a session followed and treats an identical retry as success', async () => {
	const repository = new MemoryRideSessionRepository();
	const save = SaveSession(repository, new EventBus());
	expect(await save({ ...indoor, workout })).toEqual(ok(undefined));
	expect(await save({ ...indoor, workout })).toEqual(ok(undefined));
	expect((await save({ ...indoor, workout: { ...workout, ftp: 250 } })).ok).toBe(false);
});

it('rejects malformed workout records', async () => {
	const save = SaveSession(new MemoryRideSessionRepository(), new EventBus());
	expect(await save({ ...indoor, workout: { ...workout, workoutId: ' ' } })).toEqual(
		err('Workout ID must not be empty.')
	);
	expect(await save({ ...indoor, mode: 'outdoor', workout })).toEqual(
		err('Only indoor sessions run workout steps.')
	);
	expect(
		await save({
			...indoor,
			workout: { ...workout, laps: [{ ...workout.laps[0]!, seconds: -1 }] }
		})
	).toEqual(err('Workout laps need non-negative durations.'));
	expect(await save({ ...indoor, workout: { ...workout, targetWatts: [Number.NaN] } })).toEqual(
		err('Workout targets must be watts or empty.')
	);
});

it('rejects an unknown mode and reports a repository that throws', async () => {
	const bus = new EventBus();
	expect(
		await SaveSession(
			new MemoryRideSessionRepository(),
			bus
		)({
			...indoor,
			mode: 'water' as 'indoor'
		})
	).toEqual(err('Ride session mode must be indoor or outdoor.'));
	const throwing = {
		save: async () => {
			throw new Error('disk');
		}
	};
	const result = await SaveSession(throwing, bus)(indoor);
	expect(result.ok).toBe(false);
	if (!result.ok) expect(result.error).toContain('disk');
});

it('keeps the course an indoor free ride followed and names it in SessionSaved', async () => {
	const repository = new MemoryRideSessionRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('SessionSaved', emitted);
	const ride: SaveSessionInput = {
		id: 'ride-2',
		recordingId: 'recording-2',
		mode: 'indoor',
		course: { kind: 'climb', id: 'track-1:climb' }
	};
	expect(await SaveSession(repository, bus)(ride)).toEqual(ok(undefined));
	expect(emitted).toHaveBeenCalledWith({
		id: 'recording-2',
		course: { kind: 'climb', id: 'track-1:climb' }
	});
});

it('refuses a course outdoors, beside a workout, or without an ID', async () => {
	const repository = new MemoryRideSessionRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('SessionSaved', emitted);
	const ride: SaveSessionInput = {
		id: 'ride-3',
		recordingId: 'recording-3',
		mode: 'indoor',
		course: { kind: 'route', id: 'r1' }
	};
	const save = SaveSession(repository, bus);
	expect(await save({ ...ride, mode: 'outdoor' })).toEqual(
		err('Only indoor sessions follow a course.')
	);
	expect(await save({ ...ride, course: { kind: 'river' as 'route', id: 'r1' } })).toEqual(
		err('This kind of course is unknown.')
	);
	expect(await save({ ...ride, course: { kind: 'route', id: ' ' } })).toEqual(
		err('Course ID must not be empty.')
	);
	expect(
		await save({
			...ride,
			workout: { workoutId: 'w', ftp: null, laps: [], intensity: [], targetWatts: [] }
		})
	).toEqual(err('A course cannot run beside a workout.'));
	expect(emitted).not.toHaveBeenCalled();
});

it('keeps the part of a course that was ridden, and refuses one that ends before it starts', async () => {
	const repository = new MemoryRideSessionRepository();
	const save = SaveSession(repository, new EventBus());
	const course = { kind: 'route' as const, id: 'r1', part: { fromM: 12_000, toM: 34_000 } };
	const ride: SaveSessionInput = { id: 'ride-4', recordingId: 'rec-4', mode: 'indoor', course };
	expect(await save(ride)).toEqual(ok(undefined));
	expect(await repository.forRecording('rec-4')).toMatchObject({ value: { course } });
	expect(await save({ ...ride, course: { ...course, part: { fromM: 5, toM: 5 } } })).toEqual(
		err('A part of a course needs a start before its end.')
	);
});
