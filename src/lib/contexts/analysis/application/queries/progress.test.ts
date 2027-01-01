// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { registerSports } from '$lib/shared-kernel/sports';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import {
	latestForm,
	readActivity,
	readCombinedForm,
	readCombinedProgress,
	readProgress
} from './progress';

const DAY = 86_400_000;
/** The first day of these histories, in days since 1970. */
const FIRST = 20_000;
const T0 = FIRST * DAY;
/** Today is the first day unless a test moves it. */
const clock = fixedClock(T0);

it('separates sport history and load methods', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 100, recordedAt: T0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: T0 },
		{ id: 'c', sport: 'run', tss: 7, loadMethod: 'hrTSS', recordedAt: T0 }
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
		{ id: 'a', recordedAt: T0, tss: 42 },
		{ id: 'b', recordedAt: T0 + DAY, tss: null },
		{ id: 'c', recordedAt: T0 + 3 * DAY, tss: 42 },
		{ id: 'd', recordedAt: T0 + 3 * DAY, tss: 42, simulated: true }
	]);
	const read = readActivity(repo);
	expect(await read('a')).toMatchObject({ value: { tss: 42 } });
	expect((await read('missing')).ok).toBe(false);
	const result = await readProgress(repo, fixedClock(T0 + 3 * DAY))('ride');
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
		{ id: 'a', recordedAt: T0, tss: 42 },
		{ id: 'b', recordedAt: T0 + DAY, tss: -50 }
	]);
	// Clock at day 1 so the chart includes both days.
	const result = await readProgress(repo, fixedClock(T0 + DAY))('ride');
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

it('adds every scored activity of every sport once, whatever its load method', async () => {
	const day = DAY;
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: T0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: T0 },
		// Another run, scored by heart rate because it had no pace
		{ id: 'c', sport: 'run', tss: 42, loadMethod: 'hrTSS', recordedAt: T0 + day },
		// Simulated — excluded
		{ id: 'd', sport: 'run', tss: 500, loadMethod: 'rTSS', recordedAt: T0 + day, simulated: true },
		// No load method — excluded from scoring but kept for leftOut tracking
		{ id: 'e', sport: 'run', tss: null, loadMethod: 'none', recordedAt: T0 + day },
		// Curling is not a registered sport — excluded
		{ id: 'f', sport: 'curling', tss: 500, loadMethod: 'hrTSS', recordedAt: T0 + day }
	]);
	const combined = await readCombinedProgress(repo, clock)();
	expect(combined.ok).toBe(true);
	if (!combined.ok) return;
	expect(combined.value.sports).toEqual(['ride', 'run']);
	expect(combined.value.methods).toEqual(['hrTSS', 'powerTSS', 'rTSS']);
	const days = combined.value.pmc[0]!.days;
	// Day 0: ride 42 + run 42 = 84 total load
	expect(days[0]!.ctl).toBeCloseTo(84 / 42);
	expect(days[0]!.atl).toBeCloseTo(84 / 7);
	// Day 1: the hrTSS run counts, the run without a load is left out
	expect(days[1]!.ctl).toBeCloseTo(2 + (42 - 2) / 42);
	expect(days[1]!.leftOut).toBe(1);
});

it('counts unscored activities as left out in the combined chart and reports errors', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: T0 },
		{ id: 'b', sport: 'run', tss: null, loadMethod: 'rTSS', recordedAt: T0 }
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
		{ id: 'a', tss: 42, recordedAt: T0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: T0 }
	]);
	expect(await readCombinedForm(repo, clock)()).toMatchObject({
		ok: true,
		value: {
			day: '2024-10-04',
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
			id: 'paddle',
			label: 'Paddle',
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
		{ id: 'a', tss: 42, recordedAt: T0 },
		{ id: 'b', sport: 'paddle', tss: 42, loadMethod: 'hrTSS', recordedAt: T0 },
		// A sport without load adds nothing and never makes the day unknown.
		{ id: 'c', sport: 'walk', tss: null, loadMethod: 'hrTSS', recordedAt: T0 }
	]);
	expect(await readCombinedForm(repo, clock, registry.value)()).toMatchObject({
		ok: true,
		value: {
			day: '2024-10-04',
			ctl: 2,
			atl: 12,
			tsb: -10,
			leftOut: 0,
			sports: ['paddle', 'ride'],
			methods: ['hrTSS', 'powerTSS']
		}
	});
	// Without the registration it is not scored under another sport's rules.
	expect(await readCombinedForm(repo, clock)()).toMatchObject({
		value: { sports: ['ride'], ctl: 1 }
	});
});

it('counts a day without an activity as rest and runs the series on to today', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: T0 },
		{ id: 'b', tss: 42, recordedAt: T0 + 2 * DAY }
	]);
	const read = await readCombinedProgress(repo, fixedClock(T0 + 30 * DAY + 3600_000))();
	const days = read.ok ? read.value.pmc[0]!.days : [];
	expect(days.map((point) => point.day)).toEqual(
		Array.from({ length: 31 }, (_, day) => FIRST + day)
	);
	// The rest day between the rides decays the estimate instead of restarting it.
	const second = 1 + (0 - 1) / 42 + (42 - (1 - 1 / 42)) / 42;
	expect(days[2]!.ctl).toBeCloseTo(second);
	// A month later fatigue has almost gone and form is positive.
	const today = days[30]!;
	expect(today.atl).toBeCloseTo(days[2]!.atl! * (6 / 7) ** 28);
	expect(today.ctl).toBeCloseTo(days[2]!.ctl! * (41 / 42) ** 28);
	expect(today.tsb).toBeGreaterThan(0);
	expect(await readCombinedForm(repo, fixedClock(T0 + 30 * DAY))()).toMatchObject({
		value: { day: '2024-11-03' }
	});
	// An activity dated after the clock (another device's clock) still ends the series.
	expect(await readCombinedForm(repo, fixedClock(T0 + DAY))()).toMatchObject({
		value: { day: '2024-10-06' }
	});
});

it('counts every scored activity once when a sport mixes load methods', async () => {
	const rides = (mixed: boolean) =>
		new MemoryRecordingRepository(
			Array.from({ length: 60 }, (_, i) => ({
				id: `r${i}`,
				tss: 60,
				loadMethod: mixed && i % 2 ? ('hrTSS' as const) : ('powerTSS' as const),
				recordedAt: T0 + i * DAY
			}))
		);
	const today = fixedClock(T0 + 59 * DAY);
	const power = await readCombinedForm(rides(false), today)();
	const mixed = await readCombinedForm(rides(true), today)();
	expect(mixed.ok && mixed.value?.ctl).toBe(power.ok && power.value?.ctl);
	expect(mixed).toMatchObject({ value: { leftOut: 0, methods: ['hrTSS', 'powerTSS'] } });
});

it('uses 42 and 7 days for everyone, however long the history', async () => {
	const repo = new MemoryRecordingRepository(
		Array.from({ length: 100 }, (_, week) => ({
			id: `w${week}`,
			tss: 50,
			recordedAt: T0 + week * 7 * DAY
		}))
	);
	const read = await readCombinedProgress(repo, fixedClock(T0 + 99 * 7 * DAY + DAY))();
	const days = read.ok ? read.value.pmc[0]!.days : [];
	const [ride, rest] = days.slice(-2);
	expect(rest!.ctl).toBeCloseTo((ride!.ctl! * 41) / 42);
	expect(rest!.atl).toBeCloseTo((ride!.atl! * 6) / 7);
});

it('keeps one activity with an impossible date out of the series', async () => {
	const rides = [0, 1, 2].map((day) => ({ id: `r${day}`, tss: 42, recordedAt: T0 + day * DAY }));
	const today = fixedClock(T0 + 2 * DAY);
	const read = (extra: object[]) =>
		readCombinedProgress(
			new MemoryRecordingRepository([...rides, ...(extra as typeof rides)]),
			today
		)();
	const good = await read([]);
	const odd = await read([
		{ id: 'future', tss: 42, recordedAt: T0 + 2000 * DAY },
		{ id: 'old', tss: 42, recordedAt: 0 },
		{ id: 'older', tss: null, recordedAt: -DAY }
	]);
	expect(odd.ok && odd.value.pmc).toEqual(good.ok && good.value.pmc);
});
