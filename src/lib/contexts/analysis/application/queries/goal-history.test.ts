// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import type { Recording } from '../dto';
import { readGoalHistory } from './goal-history';

/** Deterministic fixture dates. Assessment day: 2026-12-21 (Monday). */
const UTC = 'UTC';
const AMSTERDAM = 'Europe/Amsterdam';
const assessmentDay = '2026-12-21';
const clock = fixedClock(Date.UTC(2026, 11, 21, 18));

/** Helper: epoch for a UTC date at 10:00. */
const utc = (day: string, hour = 10) =>
	Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);

describe('readGoalHistory', () => {
	it('returns empty when only simulations or undated recordings exist', async () => {
		const query = readGoalHistory(
			new MemoryRecordingRepository([
				{ id: 'sim', sport: 'ride', recordedAt: utc('2026-12-01'), simulated: true },
				{ id: 'undated', sport: 'ride' }
			]),
			clock
		);
		expect(await query(UTC, assessmentDay)).toEqual(ok([]));
	});

	it('counts the week around New Year once', async () => {
		const query = readGoalHistory(
			new MemoryRecordingRepository([
				{ id: 'wed', sport: 'ride', recordedAt: utc('2026-12-30'), durationMinutes: 60 },
				{ id: 'sat', sport: 'ride', recordedAt: utc('2027-01-02'), durationMinutes: 60 }
			]),
			fixedClock(utc('2027-01-03'))
		);
		expect(await query(UTC, '2027-01-03')).toMatchObject({ value: [{ activeWeeks: 1 }] });
	});

	it('counts the weeks of a sport over all ways of measuring it', async () => {
		const ride = { sport: 'ride', durationMinutes: 60, tss: 40 } as const;
		const query = readGoalHistory(
			new MemoryRecordingRepository([
				{ id: 'a', ...ride, recordedAt: utc('2026-12-01'), loadMethod: 'powerTSS' },
				{ id: 'b', ...ride, recordedAt: utc('2026-12-08'), loadMethod: 'hrTSS' },
				{ id: 'c', ...ride, recordedAt: utc('2026-12-09'), loadMethod: 'powerTSS' }
			]),
			clock
		);
		expect(await query(UTC, assessmentDay)).toMatchObject({
			value: [{ activeWeeks: 2 }, { activeWeeks: 2 }]
		});
	});

	it('rejects an invalid assessment day', async () => {
		const query = readGoalHistory(new MemoryRecordingRepository([]), clock);
		const result = await query(UTC, 'not-a-date');
		expect(result.ok).toBe(false);
	});

	it('aggregates a ride history over the 56-day window', async () => {
		const rides: readonly Recording[] = [
			// Week 1 (earliest in window): 2026-10-27 is 55 days before 2026-12-21
			{ id: 'r1', sport: 'ride', recordedAt: utc('2026-10-27'), durationMinutes: 120, tss: 80 },
			// Week 3:
			{ id: 'r2', sport: 'ride', recordedAt: utc('2026-11-10'), durationMinutes: 150, tss: 100 },
			// Week 5:
			{ id: 'r3', sport: 'ride', recordedAt: utc('2026-11-24'), durationMinutes: 180, tss: 120 },
			// Week 8 (assessment week):
			{
				id: 'r4',
				sport: 'ride',
				recordedAt: utc('2026-12-15'),
				durationMinutes: 200,
				tss: 140,
				summary: {
					elevationGainM: 800,
					distanceM: 50000,
					movingSeconds: 12000,
					avgSpeedKmh: 30,
					avgHr: null,
					avgPower: null,
					workKj: null,
					source: 'track'
				}
			},
			// Outside the 56-day window (2026-10-26 is 56 days before):
			{ id: 'old', sport: 'ride', recordedAt: utc('2026-10-20'), durationMinutes: 300, tss: 200 }
		];
		const result = await readGoalHistory(new MemoryRecordingRepository(rides), clock)(
			UTC,
			assessmentDay
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(1);
		const entry = result.value[0]!;
		expect(entry.sport).toBe('ride');
		expect(entry.loadMethod).toBe('powerTSS');
		// 4 activities in window, spread over 4 distinct weeks
		expect(entry.activeWeeks).toBe(4);
		// Total duration: 120+150+180+200 = 650 min / 8 weeks = 81.25 → 81
		expect(entry.weeklyMinutes).toBe(81);
		// Total TSS: 80+100+120+140 = 440 / 8 = 55
		expect(entry.weeklyTss).toBe(55);
		// Longest session: 200 min
		expect(entry.longestSessionMinutes).toBe(200);
		// No z4plusMinutes data → null
		expect(entry.intensityMinutes).toBeNull();
	});

	it('keeps sports and load methods separate', async () => {
		const records: readonly Recording[] = [
			{
				id: 'ride1',
				sport: 'ride',
				recordedAt: utc('2026-12-01'),
				durationMinutes: 120,
				tss: 80,
				loadMethod: 'powerTSS'
			},
			{
				id: 'run1',
				sport: 'run',
				recordedAt: utc('2026-12-02'),
				durationMinutes: 60,
				tss: 50,
				loadMethod: 'rTSS'
			},
			{
				id: 'ride2',
				sport: 'ride',
				recordedAt: utc('2026-12-03'),
				durationMinutes: 90,
				tss: 60,
				loadMethod: 'powerTSS'
			}
		];
		const result = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			UTC,
			assessmentDay
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(2);
		const sports = result.value.map((e) => e.sport).sort();
		expect(sports).toEqual(['ride', 'run']);
	});

	it('excludes recordings outside the 56-day window', async () => {
		const records: readonly Recording[] = [
			// Window starts 2026-10-27 (55 days before 2026-12-21, inclusive).
			// 2026-10-26 is day 57 → outside.
			{
				id: 'edge-out',
				sport: 'ride',
				recordedAt: utc('2026-10-26'),
				durationMinutes: 200,
				tss: 150
			},
			// 2026-10-27 is day 56 → first day inside the window.
			{
				id: 'edge-in',
				sport: 'ride',
				recordedAt: utc('2026-10-27'),
				durationMinutes: 100,
				tss: 70
			},
			// Assessment day itself:
			{ id: 'today', sport: 'ride', recordedAt: utc('2026-12-21'), durationMinutes: 60, tss: 40 }
		];
		const result = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			UTC,
			assessmentDay
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(1);
		// Only edge-in and today are in window: 100+60=160 min / 8 = 20
		expect(result.value[0]!.weeklyMinutes).toBe(20);
	});

	it('handles local timezone day boundaries', async () => {
		// A recording at 2026-12-20T23:30:00Z is 2026-12-21T00:30 in Amsterdam (UTC+1)
		// So it counts as part of the assessment day in Amsterdam, but not in UTC.
		const records: readonly Recording[] = [
			{
				id: 'late',
				sport: 'ride',
				recordedAt: Date.parse('2026-12-20T23:30:00Z'),
				durationMinutes: 60,
				tss: 40
			}
		];
		// In UTC: 2026-12-20 is within the window
		const utcResult = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			UTC,
			assessmentDay
		);
		expect(utcResult.ok).toBe(true);
		if (utcResult.ok) expect(utcResult.value).toHaveLength(1);

		// In Amsterdam: also within the window (just a different day)
		const amsResult = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			AMSTERDAM,
			assessmentDay
		);
		expect(amsResult.ok).toBe(true);
		if (amsResult.ok) expect(amsResult.value).toHaveLength(1);
	});

	it('leaves missing values as null, never zero-filled', async () => {
		const records: readonly Recording[] = [
			// Recording with no duration, no TSS, no summary
			{ id: 'sparse', sport: 'ride', recordedAt: utc('2026-12-10') }
		];
		const result = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			UTC,
			assessmentDay
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(1);
		const entry = result.value[0]!;
		expect(entry.weeklyMinutes).toBeNull();
		expect(entry.weeklyTss).toBeNull();
		expect(entry.longestSessionMinutes).toBeNull();
		expect(entry.intensityMinutes).toBeNull();
	});

	it('rejects recordings with invalid measurements', async () => {
		const records: readonly Recording[] = [
			{ id: 'bad', sport: 'ride', recordedAt: utc('2026-12-10'), durationMinutes: -5 }
		];
		const result = await readGoalHistory(new MemoryRecordingRepository(records), clock)(
			UTC,
			assessmentDay
		);
		expect(result.ok).toBe(false);
	});
});
