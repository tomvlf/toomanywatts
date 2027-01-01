// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { Recording } from '../../domain/model';
import type { ThresholdEntry } from '../../domain/thresholds';
import { AddTypedSwim, type TypedSwimInput } from './AddTypedSwim';
import '../../domain/events';

const start = Date.parse('2027-01-01T10:00:00Z');
const input: TypedSwimInput = {
	recordedAt: start,
	distanceM: 3000,
	durationSeconds: 3600,
	sessionRpe: 7
};
const threshold = (paceSeconds: number | null, effectiveFrom = 0): ThresholdEntry => ({
	id: `swim:${effectiveFrom}`,
	sport: 'swim',
	effectiveFrom,
	ftp: null,
	paceSeconds,
	hr: null,
	enteredAt: 0
});

function setup(entries: readonly ThresholdEntry[] = [], here: Recording[] = []) {
	const saved: Recording[] = [];
	const bus = new EventBus();
	const add = AddTypedSwim({
		writer: {
			save: async (recording) => {
				saved.push(recording);
				return ok(undefined);
			}
		},
		recordings: new MemoryRecordingRepository(here),
		thresholds: new MemoryThresholdHistoryRepository(entries),
		newId: () => '1',
		clock: fixedClock(start + 3_600_000),
		bus
	});
	return { add, saved, bus };
}

describe('AddTypedSwim', () => {
	it('stores the typed summary and scores distance and time against the CSS in effect', async () => {
		const { add, saved, bus } = setup([threshold(1200)]);
		let announced = '';
		bus.on('TypedSwimRecorded', ({ id }) => (announced = id));
		const result = await add({ ...input, planId: 'plan-1', plannedSessionId: 'session-1' });
		expect(result).toMatchObject({
			ok: true,
			value: {
				id: 'typed-swim-1',
				typed: true,
				sport: 'swim',
				recordedAt: start,
				durationMinutes: 60,
				sessionRpe: 7,
				tss: 100,
				loadMethod: 'sTSS',
				planId: 'plan-1',
				plannedSessionId: 'session-1',
				summary: { distanceM: 3000, movingSeconds: 3600, source: 'typed' }
			}
		});
		expect(saved).toHaveLength(1);
		expect(announced).toBe('typed-swim-1');
	});

	it('keeps RPE but leaves load unknown without CSS, and never uses a later CSS', async () => {
		const { add } = setup([threshold(1200, start + 86_400_000)]);
		const result = await add(input);
		expect(result).toMatchObject({
			ok: true,
			value: { sessionRpe: 7, tss: null, loadMethod: 'none' }
		});
	});

	it('rejects invalid measurements and incomplete plan links before writing', async () => {
		const { add, saved } = setup([threshold(1200)]);
		expect((await add({ ...input, distanceM: 0 })).ok).toBe(false);
		expect((await add({ ...input, durationSeconds: 0 })).ok).toBe(false);
		expect((await add({ ...input, distanceM: 1500, durationSeconds: 300 })).ok).toBe(false);
		expect((await add({ ...input, sessionRpe: 11 })).ok).toBe(false);
		expect((await add({ ...input, planId: 'plan-1' })).ok).toBe(false);
		expect(saved).toEqual([]);
	});

	it('refuses a swim of a later day, but not one of later today', async () => {
		const { add } = setup();
		expect((await add({ ...input, recordedAt: start + 3 * 86_400_000 })).ok).toBe(false);
		expect((await add({ ...input, recordedAt: start + 3_660_000 })).ok).toBe(true);
	});

	it('refuses a swim that already came in from a watch', async () => {
		const watch = (distanceM: number): Recording => ({
			id: 'watch',
			sport: 'swim',
			recordedAt: start - 1_800_000,
			summary: {
				distanceM,
				movingSeconds: 3000,
				elevationGainM: null,
				avgSpeedKmh: 3.6,
				avgHr: null,
				avgPower: null,
				workKj: null,
				source: 'samples'
			}
		});
		const same = setup([], [watch(2900)]);
		expect((await same.add(input)).ok).toBe(false);
		expect(same.saved).toEqual([]);
		// Another swim on the same day is a swim of its own.
		expect((await setup([], [watch(1000)]).add(input)).ok).toBe(true);
	});
});
