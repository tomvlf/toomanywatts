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
		{ method: 'rTSS', days: [{ ctl: 1, atl: 6 }] },
		{ method: 'hrTSS', days: [{ atl: 1 }] }
	]);
	expect(await readProgress(repo, clock)('ride')).toMatchObject({
		value: { records: [{ id: 'a' }] }
	});
});

it('breaks PMC at unknown loads, skips simulated training and reports storage errors', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', recordedAt: 0, tss: 42 },
		{ id: 'b', recordedAt: 86400000, tss: null },
		{ id: 'c', recordedAt: 3 * 86400000, tss: 42 },
		{ id: 'd', recordedAt: 3 * 86400000, tss: 42, simulated: true }
	]);
	const read = readActivity(repo);
	expect(await read('a')).toMatchObject({ value: { tss: 42 } });
	expect((await read('missing')).ok).toBe(false);
	expect(await readProgress(repo, clock)('ride')).toMatchObject({
		value: {
			pmc: [
				{
					days: [{ ctl: 1 }, { ctl: null, tsb: null }, { day: 2, ctl: 0, atl: 0 }, { ctl: 1 }]
				}
			]
		}
	});
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	vi.spyOn(repo, 'get').mockRejectedValue(Error('closed'));
	expect(await read('a')).toMatchObject({ ok: false, error: expect.stringContaining('closed') });
	expect(await readProgress(repo, clock)('ride')).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('takes the stats strip from the newest day across methods and skips empty series', () => {
	const point = { ctl: 1, atl: 2, tsb: -1 };
	expect(
		latestForm('ride', [
			{ method: 'powerTSS', days: [{ day: 1, ...point }] },
			{ method: 'hrTSS', days: [] },
			{ method: 'trimp', days: [{ day: 0, ctl: null, atl: null, tsb: null }] }
		])
	).toEqual({ sport: 'ride', method: 'powerTSS', day: '1970-01-02', ...point });
	expect(latestForm('ride', [{ method: 'hrTSS', days: [] }])).toBeNull();
});

it('adds up every sport and load method per day for the combined chart', async () => {
	const day = 86_400_000;
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: 0 },
		{ id: 'c', sport: 'run', tss: 42, loadMethod: 'hrTSS', recordedAt: day },
		{ id: 'd', sport: 'run', tss: 500, loadMethod: 'rTSS', recordedAt: day, simulated: true },
		{ id: 'e', sport: 'run', tss: null, loadMethod: 'none', recordedAt: day },
		{ id: 'f', sport: 'swim', tss: 500, loadMethod: 'hrTSS', recordedAt: day }
	]);
	const combined = await readCombinedProgress(repo, clock)();
	expect(combined).toEqual({
		ok: true,
		value: {
			sports: ['ride', 'run'],
			methods: ['hrTSS', 'powerTSS', 'rTSS'],
			pmc: [
				{
					method: 'all sports',
					days: [
						{ day: 0, ctl: 2, atl: 12, tsb: -10 },
						{ day: 1, ctl: 2 + 40 / 42, atl: 12 + 30 / 7, tsb: 2 + 40 / 42 - (12 + 30 / 7) }
					]
				}
			]
		}
	});
});

it('makes a day with an unscored activity unknown in the combined chart and reports errors', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 42, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: null, loadMethod: 'rTSS', recordedAt: 0 }
	]);
	expect(await readCombinedProgress(repo, clock)()).toMatchObject({
		value: { pmc: [{ days: [{ ctl: null, atl: null, tsb: null }] }] }
	});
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
	expect(await readCombinedForm(repo, clock)()).toEqual({
		ok: true,
		value: {
			day: '1970-01-01',
			ctl: 2,
			atl: 12,
			tsb: -10,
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
	expect(await readCombinedForm(repo, clock, registry.value)()).toEqual({
		ok: true,
		value: {
			day: '1970-01-01',
			ctl: 2,
			atl: 12,
			tsb: -10,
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
