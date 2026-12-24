// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { registerSports } from '$lib/shared-kernel/sports';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import {
	computeAcwr,
	estimateTimeConstants,
	latestForm,
	readActivity,
	readCombinedForm,
	readCombinedProgress,
	readProgress
} from './progress';

const DAY = 86_400_000;
/** Today is day 0 unless a test moves it. */
const clock = fixedClock(0);

it('separates sport history and load methods', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 100, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: 0 },
		{ id: 'c', sport: 'run', tss: 7, loadMethod: 'hrTSS', recordedAt: 0 }
	]);
	const run = await readProgress(repo, clock)('run');
	expect(run.ok && run.value.pmc).toMatchObject([
		{ method: 'rTSS', days: [{ ctl: 1, atl: 6, leftOut: 0 }] },
		{ method: 'hrTSS', days: [{ atl: 1, leftOut: 0 }] }
	]);
	expect(await readProgress(repo, clock)('ride')).toMatchObject({
		value: { records: [{ id: 'a' }] }
	});
});

it('leaves unscored activities out without breaking the PMC, skips simulations and reports storage errors', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', recordedAt: 0, tss: 42 },
		{ id: 'b', recordedAt: DAY, tss: null },
		{ id: 'c', recordedAt: 3 * DAY, tss: 42 },
		{ id: 'd', recordedAt: 3 * DAY, tss: 42, simulated: true }
	]);
	const read = readActivity(repo);
	expect(await read('a')).toMatchObject({ value: { tss: 42 } });
	expect((await read('missing')).ok).toBe(false);
	const result = await readProgress(repo, clock)('ride');
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const days = result.value.pmc[0]!.days;
	// Day 0: 42 TSS, no unscored
	expect(days[0]).toMatchObject({ ctl: 1, leftOut: 0 });
	// Day 1: unscored activity is left out, estimate carries on (not reset to null)
	expect(days[1]!.leftOut).toBe(1);
	expect(days[1]!.ctl).not.toBeNull();
	// Day 2: rest day, still counts the unscored activity from day 1
	expect(days[2]!.leftOut).toBe(1);
	// Day 3: new activity, unscored from day 1 still within 42-day window
	expect(days[3]!.leftOut).toBe(1);
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	vi.spyOn(repo, 'get').mockRejectedValue(Error('closed'));
	expect(await read('a')).toMatchObject({ ok: false, error: expect.stringContaining('closed') });
	expect(await readProgress(repo, clock)('ride')).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('rejects negative TSS values in the PMC', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', recordedAt: 0, tss: 42 },
		{ id: 'b', recordedAt: DAY, tss: -50 }
	]);
	// Clock at day 1 so the chart includes both days.
	const result = await readProgress(repo, fixedClock(DAY))('ride');
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const days = result.value.pmc[0]!.days;
	// Day 0 has valid TSS
	expect(days[0]!.ctl).toBe(1);
	// Day 1: negative TSS is rejected, treated as no load (rest day).
	// The negative value must not produce negative CTL.
	expect(days[1]!.ctl).toBeGreaterThanOrEqual(0);
});

it('takes the stats strip from the newest day across methods and skips empty series', () => {
	const point = { ctl: 1, atl: 2, tsb: -1, leftOut: 0 };
	expect(
		latestForm('ride', [
			{ method: 'powerTSS', days: [{ day: 1, ...point }] },
			{ method: 'hrTSS', days: [] },
			{ method: 'trimp', days: [{ day: 0, ctl: null, atl: null, tsb: null, leftOut: 0 }] }
		])
	).toMatchObject({ sport: 'ride', method: 'powerTSS', day: '1970-01-02', ...point });
	expect(latestForm('ride', [{ method: 'hrTSS', days: [] }])).toBeNull();
});

it('uses one primary load method per sport in the combined chart, not summing across methods', async () => {
	const day = DAY;
	const repo = new MemoryRecordingRepository([
		// Ride with powerTSS (primary for ride)
		{ id: 'a', tss: 42, recordedAt: 0 },
		// Run with rTSS (primary for run, preferred over hrTSS)
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: 0 },
		// Same run also has hrTSS — should NOT be double-counted
		{ id: 'c', sport: 'run', tss: 42, loadMethod: 'hrTSS', recordedAt: day },
		// Simulated — excluded
		{ id: 'd', sport: 'run', tss: 500, loadMethod: 'rTSS', recordedAt: day, simulated: true },
		// No load method — excluded from scoring but kept for leftOut tracking
		{ id: 'e', sport: 'run', tss: null, loadMethod: 'none', recordedAt: day },
		// Swim is not a registered sport — excluded
		{ id: 'f', sport: 'swim', tss: 500, loadMethod: 'hrTSS', recordedAt: day }
	]);
	const combined = await readCombinedProgress(repo, clock)();
	expect(combined.ok).toBe(true);
	if (!combined.ok) return;
	// Only ride (powerTSS) and run (rTSS as primary) are included.
	// The hrTSS run on day 1 is NOT added because rTSS is the primary method for run.
	expect(combined.value.sports).toEqual(['ride', 'run']);
	expect(combined.value.methods).toEqual(['powerTSS', 'rTSS']);
	const days = combined.value.pmc[0]!.days;
	// Day 0: ride 42 + run 42 = 84 total load
	expect(days[0]!.ctl).toBeCloseTo(84 / 42);
	expect(days[0]!.atl).toBeCloseTo(84 / 7);
	// Day 1: the hrTSS run is excluded (not primary), the null-TSS run is left out
	// So day 1 is a rest day with 1 leftOut activity
	expect(days[1]!.leftOut).toBe(1);
});

it('counts unscored activities as left out in the combined chart and reports errors', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: null, loadMethod: 'rTSS', recordedAt: 0 }
	]);
	const result = await readCombinedProgress(repo, clock)();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const days = result.value.pmc[0]!.days;
	// Day 0: ride has 42 TSS, run has null TSS (left out)
	// The estimate uses the 42 from the ride and counts 1 leftOut
	expect(days[0]!.ctl).toBeCloseTo(42 / 42);
	expect(days[0]!.leftOut).toBe(1);
	// readCombinedForm also exposes leftOut
	const form = await readCombinedForm(repo, clock)();
	expect(form.ok && form.value).toMatchObject({ leftOut: 1 });
	expect(await readCombinedProgress(new MemoryRecordingRepository([]), clock)()).toEqual({
		ok: true,
		value: { sports: [], methods: [], pmc: [] }
	});
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	expect(await readCombinedProgress(repo, clock)()).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('reads the newest all-sports form with what it added up, or null without scored load', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: 0 }
	]);
	expect(await readCombinedForm(repo, clock)()).toMatchObject({
		ok: true,
		value: {
			day: '1970-01-01',
			ctl: 2,
			atl: 12,
			tsb: -10,
			leftOut: 0,
			sports: ['ride', 'run'],
			methods: ['powerTSS', 'rTSS']
		}
	});
	expect(await readCombinedForm(new MemoryRecordingRepository([]), clock)()).toEqual({
		ok: true,
		value: null
	});
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	expect((await readCombinedForm(repo, clock)()).ok).toBe(false);
});

it('counts a sport registered later in the all-sports series when it scores load', async () => {
	const registry = registerSports(
		{
			id: 'row',
			label: 'Row',
			indoorControl: [],
			outdoorSensors: ['hr'],
			metrics: ['load'],
			load: 'hrTSS',
			autoPauseSpeed: 0.5,
			unit: 'pace'
		},
		{
			id: 'walk',
			label: 'Walk',
			indoorControl: [],
			outdoorSensors: ['gps'],
			metrics: [],
			load: 'none',
			autoPauseSpeed: 0.3,
			unit: 'pace'
		}
	);
	if (!registry.ok) throw Error(registry.error);
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', sport: 'row', tss: 42, loadMethod: 'hrTSS', recordedAt: 0 },
		// A sport without load adds nothing and never makes the day unknown.
		{ id: 'c', sport: 'walk', tss: null, loadMethod: 'hrTSS', recordedAt: 0 }
	]);
	expect(await readCombinedForm(repo, clock, registry.value)()).toMatchObject({
		ok: true,
		value: {
			day: '1970-01-01',
			ctl: 2,
			atl: 12,
			tsb: -10,
			leftOut: 0,
			sports: ['ride', 'row'],
			methods: ['hrTSS', 'powerTSS']
		}
	});
	// Without the registration the row is not scored under another sport's rules.
	expect(await readCombinedForm(repo, clock)()).toMatchObject({
		value: { sports: ['ride'], ctl: 1 }
	});
});

it('counts a day without an activity as rest and runs the series on to today', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', tss: 42, recordedAt: 2 * DAY }
	]);
	const read = await readCombinedProgress(repo, fixedClock(30 * DAY + 3600_000))();
	const days = read.ok ? read.value.pmc[0]!.days : [];
	expect(days.map((point) => point.day)).toEqual(Array.from({ length: 31 }, (_, day) => day));
	// The rest day between the rides decays the estimate instead of restarting it.
	const second = 1 + (0 - 1) / 42 + (42 - (1 - 1 / 42)) / 42;
	expect(days[2]!.ctl).toBeCloseTo(second);
	// A month later fatigue has almost gone and form is positive.
	const today = days[30]!;
	expect(today.atl).toBeCloseTo(days[2]!.atl! * (6 / 7) ** 28);
	expect(today.ctl).toBeCloseTo(days[2]!.ctl! * (41 / 42) ** 28);
	expect(today.tsb).toBeGreaterThan(0);
	expect(await readCombinedForm(repo, fixedClock(30 * DAY))()).toMatchObject({
		value: { day: '1970-01-31' }
	});
	// An activity dated after the clock (another device's clock) still ends the series.
	expect(await readCombinedForm(repo, fixedClock(0))()).toMatchObject({
		value: { day: '1970-01-03' }
	});
});

it('computes ACWR from raw daily load with rolling averages', () => {
	// Steady state: 100 TSS every day → ACWR = 1.0
	const steady = Array.from({ length: 28 }, (_, day) => ({
		day,
		load: 100,
		ctl: 50,
		atl: 50,
		tsb: 0
	}));
	expect(computeAcwr(steady)).toEqual({ acwr: 1, zone: 'sweet-spot' });

	// Spike: 100 TSS/day for 21 days, then 200 TSS/day for 7 days
	// Acute = 200, chronic = (21*100 + 7*200) / 28 = 125, ACWR = 1.6
	const spike = [
		...Array.from({ length: 21 }, (_, day) => ({ day, load: 100, ctl: 50, atl: 50, tsb: 0 })),
		...Array.from({ length: 7 }, (_, i) => ({ day: 21 + i, load: 200, ctl: 50, atl: 50, tsb: 0 }))
	];
	const spikeResult = computeAcwr(spike);
	expect(spikeResult.acwr).toBeCloseTo(1.6);
	expect(spikeResult.zone).toBe('danger');

	// Deload: 200 TSS/day for 21 days, then 50 TSS/day for 7 days
	// Acute = 50, chronic = (21*200 + 7*50) / 28 = 162.5, ACWR ≈ 0.31
	const deload = [
		...Array.from({ length: 21 }, (_, day) => ({ day, load: 200, ctl: 50, atl: 50, tsb: 0 })),
		...Array.from({ length: 7 }, (_, i) => ({ day: 21 + i, load: 50, ctl: 50, atl: 50, tsb: 0 }))
	];
	const deloadResult = computeAcwr(deload);
	expect(deloadResult.acwr).toBeCloseTo(50 / 162.5);
	expect(deloadResult.zone).toBe('low');

	// Too few days → unknown
	expect(computeAcwr(steady.slice(0, 27))).toEqual({ acwr: null, zone: 'unknown' });

	// Zero chronic load → unknown
	const zeros = Array.from({ length: 28 }, (_, day) => ({
		day,
		load: 0,
		ctl: 0,
		atl: 0,
		tsb: 0
	}));
	expect(computeAcwr(zeros)).toEqual({ acwr: null, zone: 'unknown' });
});

/** One activity a week with this load, from day 0. */
const weekly = (loads: readonly number[]) =>
	loads.map((tss, i) => ({ id: `w${i}`, tss, recordedAt: i * 7 * DAY }));

it('keeps the default time constants until eight weeks with loads are known', () => {
	const standard = { chronicDays: 42, acuteDays: 7 };
	expect(estimateTimeConstants([])).toEqual(standard);
	expect(estimateTimeConstants(weekly([50, 50, 50, 50]))).toEqual(standard);
	// Two months apart, but only three weeks were trained.
	const sparse = [0, 30, 60].map((day) => ({ id: `d${day}`, tss: 50, recordedAt: day * DAY }));
	expect(estimateTimeConstants(sparse)).toEqual(standard);
	// Weeks without any load say nothing about consistency.
	expect(estimateTimeConstants(weekly(Array(12).fill(0)))).toEqual(standard);
	// Simulated and unscored activities do not count.
	expect(
		estimateTimeConstants(weekly(Array(12).fill(50)).map((r) => ({ ...r, simulated: true })))
	).toEqual(standard);
});

it('shortens the time constants for a long, steady history and lengthens them for an erratic one', () => {
	expect(estimateTimeConstants(weekly(Array(60).fill(50)))).toEqual({
		chronicDays: 35,
		acuteDays: 5
	});
	const erratic = estimateTimeConstants(weekly([900, 1, 1, 1, 1, 1, 1, 1, 1]));
	expect(erratic.chronicDays).toBeGreaterThan(48);
	expect(erratic.chronicDays).toBeLessThanOrEqual(50);
	expect(erratic.acuteDays).toBe(10);
});
