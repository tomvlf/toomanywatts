// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import type { Recording } from '../dto';
import { readCoachingPlanningHistory } from './coaching-planning-history';

/** Deterministic fixture dates inside the four-week window ending at the newest ride. */
const november = (day: number, hour = 10) => Date.UTC(2026, 10, day, hour);
const december = (day: number, hour = 10) => Date.UTC(2026, 11, day, hour);

it('reports no history when only simulations or undated recordings exist', async () => {
	const query = readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'simulated', sport: 'ride', recordedAt: november(20), simulated: true },
			{ id: 'undated', sport: 'ride' }
		])
	);
	expect(await query()).toEqual(ok([]));
});

it('sums a supported cycling history over the four weeks ending at the newest ride', async () => {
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
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(rides))();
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
				longestSessionMinutes: 180
			}
		])
	);
});

it('keeps history missing when no dated ride carries a duration', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'untimed', sport: 'ride', recordedAt: december(5), tss: 50, thresholds: { ftp: 250 } }
		])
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
				longestSessionMinutes: null
			}
		])
	);
});

it('limits history without a usable FTP calibration for the power method', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'uncalibrated', sport: 'ride', recordedAt: december(5), durationMinutes: 60, tss: 40 }
		])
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
				longestSessionMinutes: 60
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
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(rides))();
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
				longestSessionMinutes: 120
			},
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-12-05',
				sufficiency: 'supported',
				ftpWatts: 250,
				recentWeeklyMinutes: 45,
				recentWeeklyTss: 20,
				longestSessionMinutes: 120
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
				longestSessionMinutes: 45
			}
		])
	);
});

it('rejects invalid magnitudes before they can affect a plan', async () => {
	const result = await readCoachingPlanningHistory(
		new MemoryRecordingRepository([
			{ id: 'negative', sport: 'ride', recordedAt: december(5), durationMinutes: -30 }
		])
	)();
	expect(result).toEqual(err('Recording negative contains invalid planning measurements.'));
});

it('takes the longest session from the 30 days ending at the newest recording', async () => {
	const runs: readonly Recording[] = [
		{ id: 'newest', sport: 'run', recordedAt: december(5), durationMinutes: 40 },
		// Inside 30 days, outside the four-week volume window: longest only.
		{ id: 'long', sport: 'run', recordedAt: november(6), durationMinutes: 100 },
		// Day 31 back: neither volume nor longest.
		{ id: 'older', sport: 'run', recordedAt: november(5), durationMinutes: 150 }
	];
	const result = await readCoachingPlanningHistory(new MemoryRecordingRepository(runs))();
	expect(result).toMatchObject(
		ok([{ sport: 'run', recentWeeklyMinutes: 10, longestSessionMinutes: 100 }])
	);
});
