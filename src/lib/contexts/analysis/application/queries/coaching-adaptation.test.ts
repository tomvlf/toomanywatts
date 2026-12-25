// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import {
	MemoryMorningReadingRepository,
	MemoryRecordingCoverageRepository,
	MemoryRecordingRepository,
	MemoryWellnessRepository
} from '../../domain/memory';
import { readCoachingAdaptationEvidence } from './coaching-adaptation';
import { localDay } from './activity-calendar';

const start = Date.UTC(2026, 0, 1);
const end = start + 7 * 86_400_000;

it('projects the saved worker summary for real rides without claiming complete history', async () => {
	const performance = {
		tss: null,
		loadMethod: 'none' as const,
		measuredHighZone: { seconds: 1500, firstAt: start + 1000, lastAt: start + 1_500_000 }
	};
	const query = readCoachingAdaptationEvidence(
		new MemoryRecordingRepository([
			{ id: 'measured', sport: 'ride', recordedAt: start, performance },
			{ id: 'simulated', sport: 'ride', recordedAt: start, performance, simulated: true }
		])
	);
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
			wellnessComplete: false,
			localDay: localDay(end)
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

it('reports declared coverage and every wellness check-in inside the window', async () => {
	const day = 86_400_000;
	const checkIn = (at: number, soreness: number | null) => ({
		id: new Date(at).toISOString().slice(0, 10),
		at,
		sleep: 3,
		fatigue: null,
		stress: 3,
		soreness
	});
	const wellness = new MemoryWellnessRepository([
		checkIn(start - day, 7),
		checkIn(start + 2 * day, 6),
		checkIn(start + day, 2)
	]);
	const since = start + 3 * day;
	const coverage = new MemoryRecordingCoverageRepository({
		id: 'recording-coverage',
		since,
		declaredAt: since
	});
	const query = readCoachingAdaptationEvidence(new MemoryRecordingRepository(), {
		wellness,
		coverage
	});
	expect(await query(start, end)).toEqual(
		ok({
			recordings: [],
			wellness: [
				{
					at: start + day,
					day: localDay(start + day),
					sleep: 3,
					fatigue: null,
					stress: 3,
					soreness: 2
				},
				{
					at: start + 2 * day,
					day: localDay(start + 2 * day),
					sleep: 3,
					fatigue: null,
					stress: 3,
					soreness: 6
				}
			],
			recordingsComplete: false,
			recordingsCompleteFrom: since,
			wellnessComplete: true,
			localDay: localDay(end)
		})
	);
	expect(await query(since, end)).toMatchObject(ok({ recordingsComplete: true }));
	await coverage.clear();
	expect(await query(since, end)).toMatchObject(
		ok({ recordingsComplete: false, recordingsCompleteFrom: null })
	);
	vi.spyOn(coverage, 'get').mockResolvedValue(err('Reading recording coverage failed.'));
	expect(await query(start, end)).toEqual(err('Reading recording coverage failed.'));
});

it('sends the morning readings of the 60 local days ending at the window end', async () => {
	const reading = (id: string, hrv: number | null) => ({
		id,
		source: 'intervals.icu' as const,
		at: start,
		restingHr: 48,
		hrv,
		sleepSeconds: 25_000,
		sleepScore: 80
	});
	// Local noon keeps the day the same in every time zone.
	const through = new Date(2026, 2, 1, 12).getTime();
	const morning = new MemoryMorningReadingRepository([
		reading('2026-03-02', 70),
		reading('2026-03-01', 60),
		reading('2026-01-01', 50),
		reading('2026-01-02', null),
		reading('2025-12-31', 40)
	]);
	const query = readCoachingAdaptationEvidence(new MemoryRecordingRepository(), {
		wellness: new MemoryWellnessRepository(),
		coverage: new MemoryRecordingCoverageRepository(),
		morning
	});
	expect(await query(through - 86_400_000, through)).toMatchObject(
		ok({
			morningDay: '2026-03-01',
			morning: [
				{ day: '2026-01-01', hrv: 50, restingHr: 48 },
				{ day: '2026-01-02', hrv: null, restingHr: 48 },
				{ day: '2026-03-01', hrv: 60, restingHr: 48 }
			]
		})
	);
});
