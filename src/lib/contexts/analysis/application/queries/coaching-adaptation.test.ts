// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import { readCoachingAdaptationEvidence } from './coaching-adaptation';

const start = Date.UTC(2026, 0, 1);
const end = start + 7 * 86_400_000;

it('projects the saved worker summary for real rides without claiming complete history', async () => {
	const performance = {
		tss: null,
		loadMethod: 'none' as const,
		measuredHighZone: { seconds: 1500, firstAt: start + 1000, lastAt: start + 1_500_000 }
	};
	const query = readCoachingAdaptationEvidence(new MemoryRecordingRepository([
		{ id: 'measured', sport: 'ride', recordedAt: start, performance },
		{ id: 'simulated', sport: 'ride', recordedAt: start, performance, simulated: true }
	]));
	expect(await query(start, end)).toMatchObject({
		ok: true,
		value: {
			recordingsComplete: false,
			recordings: [{ id: 'measured', measuredHighZone: performance.measuredHighZone }]
		}
	});
});

it('returns inclusive local recording evidence with null measurements and explicit incomplete coverage', async () => {
	const repository = new MemoryRecordingRepository([
		{ id: 'before', recordedAt: start - 1 },
		{ id: 'start', recordedAt: start, tss: 42, plannedSessionId: 'planned-1' },
		{ id: 'end', recordedAt: end, durationMinutes: 30 },
		{ id: 'after', recordedAt: end + 1 },
		{ id: 'untimed' }
	]);

	expect(await readCoachingAdaptationEvidence(repository)(start, end)).toEqual(
		ok({
			recordings: [
				{
					id: 'start',
					recordedAt: start,
					plannedSessionId: 'planned-1',
					durationMinutes: null,
					tss: 42,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				},
				{
					id: 'end',
					recordedAt: end,
					plannedSessionId: null,
					durationMinutes: 30,
					tss: null,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				}
			],
			wellness: [],
			recordingsComplete: false,
			wellnessComplete: false
		})
	);
});

it('rejects invalid bounds, measurements, and repository failures', async () => {
	const repository = new MemoryRecordingRepository();
	const query = readCoachingAdaptationEvidence(repository);
	expect(await query(end, start)).toEqual(
		err('Adaptation evidence bounds must be finite timestamps in ascending order.')
	);

	const invalid = new MemoryRecordingRepository([{ id: 'invalid', recordedAt: start, tss: -1 }]);
	expect(await readCoachingAdaptationEvidence(invalid)(start, end)).toEqual(
		err('Recording invalid contains invalid adaptation measurements.')
	);

	vi.spyOn(repository, 'list').mockRejectedValue(new Error('database closed'));
	expect(await query(start, end)).toEqual(
		err('Cannot read adaptation evidence from Analysis: database closed')
	);
});
