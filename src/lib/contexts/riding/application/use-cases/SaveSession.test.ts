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

	expect(
		await SaveSession(repository, bus)({ ...session, plannedSessionId: undefined })
	).toEqual(err('A planned ride must include both planId and plannedSessionId.'));
	expect(emitted).not.toHaveBeenCalled();

	const failure = SaveSession({ save: async () => err('storage unavailable') }, bus);
	expect(await failure({ ...session, planId: undefined, plannedSessionId: undefined })).toEqual(
		err('Cannot save ride session: storage unavailable')
	);
	expect(emitted).not.toHaveBeenCalled();

	expect(
		await SaveSession(repository, bus)({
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
