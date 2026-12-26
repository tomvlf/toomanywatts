// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { Recording } from '../dto';
import { readCoachingPlanningHistory } from './coaching-planning-history';

/** Deterministic fixture dates inside the four-week window ending today, 5 December. */
const november = (day: number, hour = 10) => Date.UTC(2026, 10, day, hour);
const december = (day: number, hour = 10) => Date.UTC(2026, 11, day, hour);
const clock = fixedClock(december(5, 18));

it('reports no history when only simulations or undated recordings exist', async () => {
	const query = readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'simulated', sport: 'ride', recordedAt: november(20), simulated: true },
			{ id: 'undated', sport: 'ride' }
		]),
		clock
	);
	expect(await query()).toEqual(ok([]));
});

it('sums a supported cycling history over the four weeks ending today', async () => {
	const rides: readonly Recording[] = [
		{
			id: 'week-one',
			sport: 'ride',
			recordedAt: november(14),
			durationMinutes: 150,
			tss: 100,
			thresholds: { ftp: 240 }
		},
		{
			id: 'week-two',
			sport: 'ride',
			recordedAt: november(21),
			durationMinutes: 150,
			tss: 90,
			thresholds: { ftp: 250 }
		},
		{
			id: 'week-three',
			sport: 'ride',
			recordedAt: november(28),
			durationMinutes: 120,
			tss: 80
		},
		{
			id: 'newest',
			sport: 'ride',
			recordedAt: december(5),
			durationMinutes: 180,
			tss: 110,
			thresholds: { ftp: 250 }
		},
		// Older than the window: dated, but outside the newest ride's four weeks.
		{ id: 'old', sport: 'ride', recordedAt: november(1), durationMinutes: 300, tss: 200 }
	];
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(rides), clock)();
	expect(result).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'supported',
				ftpWatts: 250,
				recentWeeklyMinutes: 150,
				recentWeeklyTss: 95,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 180,
				acuteTss: 22,
				chronicTss: 9
			}
		])
	);
});

it('keeps history missing when no dated ride carries a duration', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'untimed', sport: 'ride', recordedAt: december(5), tss: 50, thresholds: { ftp: 250 } }
		]),
		clock
	)();
	expect(result).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'missing',
				ftpWatts: 250,
				recentWeeklyMinutes: null,
				recentWeeklyTss: 13,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: null,
				acuteTss: 7,
				chronicTss: 1
			}
		])
	);
});

it('limits history without a usable FTP calibration for the power method', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'uncalibrated', sport: 'ride', recordedAt: december(5), durationMinutes: 60, tss: 40 }
		]),
		clock
	)();
	expect(result).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'limited',
				ftpWatts: null,
				recentWeeklyMinutes: 15,
				recentWeeklyTss: 10,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 60,
				acuteTss: 6,
				chronicTss: 1
			}
		])
	);
});

it('separates load methods and reports other sports with their own snapshot', async () => {
	const rides: readonly Recording[] = [
		{
			id: 'power-ride',
			sport: 'ride',
			recordedAt: december(5),
			durationMinutes: 120,
			tss: 80,
			loadMethod: 'powerTSS',
			thresholds: { ftp: 250 }
		},
		{
			id: 'hr-ride',
			sport: 'ride',
			recordedAt: december(4),
			durationMinutes: 60,
			tss: 50,
			loadMethod: 'hrTSS'
		},
		{
			id: 'run',
			sport: 'run',
			recordedAt: december(5),
			durationMinutes: 45,
			tss: 60,
			loadMethod: 'rTSS'
		}
	];
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(rides), clock)();
	expect(result).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'hrTSS',
				asOf: '2026-12-05',
				sufficiency: 'limited',
				ftpWatts: 250,
				recentWeeklyMinutes: 45,
				recentWeeklyTss: 13,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 120,
				acuteTss: 6,
				chronicTss: 1
			},
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'supported',
				ftpWatts: 250,
				recentWeeklyMinutes: 45,
				recentWeeklyTss: 20,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 120,
				acuteTss: 11,
				chronicTss: 2
			},
			{
				sport: 'run',
				loadMethod: 'rTSS',
				asOf: '2026-12-05',
				// No calibration confirmation exists for non-power methods yet.
				sufficiency: 'limited',
				ftpWatts: null,
				recentWeeklyMinutes: 11,
				recentWeeklyTss: 15,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: 45,
				acuteTss: 9,
				chronicTss: 1
			}
		])
	);
});

it('rejects invalid magnitudes before they can affect a plan', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'negative', sport: 'ride', recordedAt: december(5), durationMinutes: -30 }
		]),
		clock
	)();
	expect(result).toEqual(err('Recording negative contains invalid planning measurements.'));
});

it('takes the longest session from the 30 days ending today', async () => {
	const runs: readonly Recording[] = [
		{ id: 'newest', sport: 'run', recordedAt: december(5), durationMinutes: 40 },
		// Inside 30 days, outside the four-week volume window: longest only.
		{ id: 'long', sport: 'run', recordedAt: november(6), durationMinutes: 100 },
		// Day 31 back: neither volume nor longest.
		{ id: 'older', sport: 'run', recordedAt: november(5), durationMinutes: 150 }
	];
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(runs), clock)();
	expect(result).toMatchObject(
		ok([{ sport: 'run', recentWeeklyMinutes: 10, longestSessionMinutes: 100 }])
	);
});

it('reads the FTP in effect for someone who only imports rides', async () => {
	const rides: readonly Recording[] = [
		{ id: 'a', recordedAt: december(3), durationMinutes: 60, tss: 50, loadMethod: 'powerTSS' }
	];
	const entry = {
		id: 'entry',
		sport: 'ride',
		effectiveFrom: november(1, 0),
		ftp: 250,
		paceSeconds: null,
		hr: null,
		weightKg: null,
		enteredAt: november(1)
	} as const;
	const read = (recordings: readonly Recording[]) =>
		readCoachingPlanningHistory(
			new MemoryRecordingRepository(recordings),
			clock,
			undefined,
			new MemoryThresholdHistoryRepository([entry])
		)();
	expect(await read(rides)).toMatchObject(ok([{ ftpWatts: 250, sufficiency: 'supported' }]));
	// It also wins from an older FTP a ride in the app was ridden with.
	expect(await read([{ ...rides[0]!, thresholds: { ftp: 210 } }])).toMatchObject(
		ok([{ ftpWatts: 250 }])
	);
});

it('leaves the stops of an imported ride out of the volume and the longest session', async () => {
	const summary = {
		distanceM: 80_000,
		movingSeconds: 10_800,
		elevationGainM: null,
		avgSpeedKmh: null,
		avgHr: null,
		avgPower: null,
		workKj: null,
		source: 'track'
	} as const;
	const ride: Recording = { id: 'café', recordedAt: december(5), durationMinutes: 240, summary };
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository([ride]), clock)();
	expect(result).toMatchObject(ok([{ recentWeeklyMinutes: 45, longestSessionMinutes: 180 }]));
});

it('supports rTSS history once a threshold pace is in effect and reports where it came from', async () => {
	const runs: readonly Recording[] = [
		{
			id: 'r1',
			sport: 'run',
			loadMethod: 'rTSS',
			recordedAt: december(1),
			durationMinutes: 50,
			tss: 55
		},
		{
			id: 'r2',
			sport: 'run',
			loadMethod: 'rTSS',
			recordedAt: december(5),
			durationMinutes: 60,
			tss: 70
		},
		// A cycling FTP never calibrates running.
		{
			id: 'ride',
			sport: 'ride',
			recordedAt: december(4),
			durationMinutes: 90,
			thresholds: { ftp: 250 }
		}
	];
	const entry = (date: string, paceSeconds: number, estimate: boolean) => ({
		id: `run:${date}`,
		sport: 'run',
		effectiveFrom: Date.parse(`${date}T00:00:00Z`),
		ftp: null,
		paceSeconds,
		hr: null,
		enteredAt: 0,
		...(estimate && { paceOrigin: 'estimate' as const })
	});
	const read = (entries: ReturnType<typeof entry>[]) =>
		readCoachingPlanningHistory(
			new MemoryRecordingRepository(runs),
			clock,
			undefined,
			new MemoryThresholdHistoryRepository(entries)
		)();
	const run = async (entries: ReturnType<typeof entry>[]) => {
		const result = await read(entries);
		return result.ok ? result.value.find((item) => item.sport === 'run') : undefined;
	};

	expect(await run([])).toMatchObject({
		sufficiency: 'limited',
		thresholdPaceSeconds: null,
		thresholdPaceSource: null
	});
	expect(await run([])).not.toHaveProperty('calibrated');
	expect(await run([entry('2026-11-20', 250, true)])).toMatchObject({
		sufficiency: 'supported',
		calibrated: true,
		thresholdPaceSeconds: 250,
		thresholdPaceSource: 'estimated'
	});
	// The newest entry on or before the snapshot applies; a later one does not.
	expect(
		await run([
			entry('2026-11-20', 250, true),
			entry('2026-12-02', 245, false),
			entry('2026-12-09', 230, false)
		])
	).toMatchObject({ thresholdPaceSeconds: 245, thresholdPaceSource: 'entered' });
});

it('falls back to the newest session-typed pace when Settings has none', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{
				id: 'a',
				sport: 'run',
				loadMethod: 'rTSS',
				recordedAt: december(1),
				durationMinutes: 40,
				thresholds: { paceSeconds: 260 }
			},
			{
				id: 'b',
				sport: 'run',
				loadMethod: 'rTSS',
				recordedAt: december(3),
				durationMinutes: 40,
				thresholds: { paceSeconds: 255 }
			}
		]),
		clock
	)();
	expect(result).toMatchObject(
		ok([
			{
				sport: 'run',
				sufficiency: 'supported',
				calibrated: true,
				thresholdPaceSeconds: 255,
				thresholdPaceSource: 'session'
			}
		])
	);
});

it('lowers recent volume through a break instead of freezing it at the last ride', async () => {
	const rides: readonly Recording[] = [
		{
			id: 'last',
			sport: 'ride',
			recordedAt: december(5),
			durationMinutes: 120,
			tss: 80,
			thresholds: { ftp: 250 }
		}
	];
	const read = (day: number) =>
		readCoachingPlanningHistory(
			new MemoryRecordingRepository(rides),
			fixedClock(Date.UTC(2026, 11, day, 12))
		)();
	// A week later the ride is still in the window, the snapshot is dated today.
	expect(await read(12)).toMatchObject(
		ok([{ asOf: '2026-12-12', recentWeeklyMinutes: 30, sufficiency: 'supported' }])
	);
	// A month later the windows hold only rest: zero, not unknown, and the sport stays.
	expect(await read(5 + 31)).toEqual(
		ok([
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2027-01-05',
				sufficiency: 'limited',
				ftpWatts: 250,
				recentWeeklyMinutes: 0,
				recentWeeklyTss: 0,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				longestSessionMinutes: null,
				// A month of rest: the acute average has decayed to zero, the chronic
				// average keeps a residual — rested, not detrained-to-zero.
				acuteTss: 0,
				chronicTss: 1
			}
		])
	);
});
