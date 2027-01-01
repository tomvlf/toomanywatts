// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { RunStep, WorkoutLap } from '../../../riding/application/dto';
import type { LapStats, RangeSummary } from '../../application/queries/activity-streams';
import {
	averageOf,
	climbRows,
	distanceRows,
	intervalRows,
	lapSpans,
	repeatRows,
	timeRows,
	timeSpans
} from './sheet-rows';

const stats = (seconds: number, avgPower: number | null): LapStats => ({
	seconds,
	avgPower,
	maxPower: avgPower,
	avgHr: 150,
	avgCadence: 88,
	avgTarget: null,
	powerCoverage: 1
});
const summary = (seconds: number, avgPower: number | null, avgSpeed = 20): RangeSummary => ({
	from: 0,
	to: seconds,
	stats: stats(seconds, avgPower),
	normalizedPower: null,
	avgSpeed
});

it('averages speed over the metres covered, so a stop does not slow it down', () => {
	expect(averageOf('speed', summary(200, null), 1000)).toBe(18);
	expect(averageOf('speed', summary(200, null), null)).toBe(20);
	expect(averageOf('power', summary(200, 240), 1000)).toBe(240);
	expect(averageOf('hr', summary(200, 240), null)).toBe(150);
	expect(averageOf('cadence', summary(200, 240), null)).toBe(88);
	expect(averageOf('elevation', summary(200, 240), null)).toBeNull();
	expect(averageOf('power', null, null)).toBeNull();
});

describe('climbRows', () => {
	const october = Date.UTC(2026, 9, 3, 12);
	const climb = (id: string, seconds: number | null, before: number | null, dateMs = october) => ({
		id,
		name: `Climb ${id}`,
		startIdx: 0,
		endIdx: 9,
		distanceM: 2600,
		gainM: 137,
		avgGrade: 5.28,
		durationMs: seconds === null ? null : seconds * 1000,
		previous: before === null ? null : { durationMs: before * 1000, dateMs },
		span: { from: 0, to: 9 }
	});

	it('compares each climb with the last time and dates the column', () => {
		const list = climbRows(
			[climb('a', 561, 559), climb('b', 1110, 1196), climb('c', 300, 300), climb('d', 300, null)],
			[summary(561, 254), summary(1110, 256), summary(300, 300), summary(300, 301)],
			'power'
		);
		expect(list.title).toBe('Climbs');
		expect(list.versus).toBe('vs 3 Oct');
		expect(list.rows.map(({ delta }) => delta && [delta.text, delta.better])).toEqual([
			['+0:02', false],
			['−1:26', true],
			['Same', null],
			null
		]);
		expect(list.rows[0]).toMatchObject({ sub: '2.6 km at 5.3%', seconds: 561, value: 254 });
	});

	it('says "last" when the climbs were last ridden on different days', () => {
		const rides = [climb('a', 10, 12), climb('b', 10, 12, october + 864e5 * 5)];
		expect(climbRows(rides, [], 'power').versus).toBe('vs last');
	});

	it('has no comparison column without an earlier ride, and no time it did not measure', () => {
		const list = climbRows([climb('a', null, 12)], [], 'power');
		expect(list.versus).toBeNull();
		expect(list.rows[0]).toMatchObject({ seconds: null, value: null, delta: null });
	});
});

describe('distanceRows', () => {
	const span = (fromKm: number, toKm: number) => ({
		fromKm,
		toKm,
		from: fromKm * 300,
		to: toKm * 300
	});

	it('names kilometres and the rest, with the metres climbed', () => {
		const list = distanceRows(
			[span(0, 1), span(1, 2), span(2, 2.402)],
			[summary(300, null), summary(311, null), summary(120, null)],
			[1.2, null, 0],
			'speed'
		);
		expect(list.title).toBe('Kilometres');
		expect(list.rows.map(({ name, sub }) => [name, sub])).toEqual([
			['Km 1', '1 m up'],
			['Km 2', null],
			['Last 400 m', '0 m up']
		]);
		expect(list.rows[0].value).toBe(12);
	});

	it('names longer stretches by their ends', () => {
		const list = distanceRows([span(0, 10), span(10, 20), span(20, 22.4)], [], [], 'speed');
		expect(list.rows.map(({ name }) => name)).toEqual(['Km 0 to 10', 'Km 10 to 20', 'Last 2.4 km']);
		expect(list.rows[0]).toMatchObject({ seconds: null, value: null });
	});
});

it('cuts a session without a route into equal times and leaves pauses out', () => {
	const spans = timeSpans(1500, 12);
	expect(spans).toHaveLength(5);
	expect(spans[4]).toEqual({ from: 1200, to: 1500 });
	expect(timeSpans(0, 12)).toEqual([]);
	const list = timeRows(spans.slice(0, 2), [summary(300, 180), summary(0, null)], 'power');
	expect(list.rows.map(({ name, value }) => [name, value])).toEqual([['0:00 to 5:00', 180]]);
});

describe('intervalRows', () => {
	const step = (phase: RunStep['phase'], watts: number, to = watts): RunStep => ({
		phase,
		seconds: 600,
		from: { watts, percent: null, pace: null, hr: null },
		to: { watts: to, percent: null, pace: null, hr: null },
		cadence: null
	});
	const lap = (index: number, status: WorkoutLap['status'] = 'completed'): WorkoutLap => ({
		index,
		startedAt: index * 600,
		seconds: 600,
		extendedBy: 0,
		status
	});
	const laps = [0, 1, 2, 3, 4].map((index) => lap(index));
	const runs = laps.map(({ index }) => ({ step: index, from: index * 600, to: index * 600 + 600 }));
	const watts = [120, 252, 135, 252, 120];
	const names = (steps: RunStep[] | null) =>
		intervalRows({ laps, steps, stats: null, ftp: 265, previous: null }, runs).rows.map(
			({ name }) => name
		);

	it('names warm-up, work, recovery and cool-down by their section', () => {
		const phases = ['warmup', 'main', 'main', 'main', 'cooldown'] as const;
		expect(names(watts.map((value, i) => step(phases[i], value)))).toEqual([
			'Warm-up',
			'Interval 1',
			'Easy',
			'Interval 2',
			'Cool-down'
		]);
	});

	it('works them out for a plain list of steps', () => {
		expect(names(watts.map((value) => step('main', value)))).toEqual([
			'Warm-up',
			'Interval 1',
			'Easy',
			'Interval 2',
			'Cool-down'
		]);
	});

	it('calls one steady effort work and numbers steps it cannot describe', () => {
		expect(names(watts.map(() => step('main', 180)))[0]).toBe('Interval 1');
		expect(names(null)).toEqual(['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5']);
	});

	it('compares power with the last time and says what was not finished', () => {
		const list = intervalRows(
			{
				laps: [lap(0), lap(1), lap(2, 'skipped')],
				steps: [step('main', 252), step('main', 252), step('main', 252)],
				stats: [stats(600, 255), stats(600, 253.4), null],
				ftp: 265,
				previous: {
					recordedAt: Date.UTC(2026, 11, 1, 12),
					laps: [lap(0), lap(1), lap(2)],
					stats: [stats(600, 240), stats(600, 253), stats(600, 250)]
				}
			},
			runs
		);
		expect(list.versus).toBe('vs 1 Dec');
		expect(list.rows.map(({ delta }) => delta?.text ?? null)).toEqual(['+15 W', 'Same', null]);
		expect(list.rows[2].sub).toBe('Target 252 W, Skipped');
	});
});

it('finds when each lap ran, also for a step that ran twice', () => {
	const lap = (index: number): WorkoutLap => ({
		index,
		startedAt: 0,
		seconds: 1,
		extendedBy: 0,
		status: 'completed'
	});
	const runs = [
		{ step: 0, from: 0, to: 10 },
		{ step: 1, from: 10, to: 20 },
		{ step: 0, from: 20, to: 30 }
	];
	expect(lapSpans([lap(0), lap(1), lap(0), lap(5)], runs)).toEqual([
		{ from: 0, to: 10 },
		{ from: 10, to: 20 },
		{ from: 20, to: 30 },
		null
	]);
});

it('lists the stretches of a swim with their pace and the rest after them', () => {
	const repeats = [
		{ from: 0, to: 100, seconds: 100, metres: 100, rest: 20 },
		{ from: 120, to: 180, seconds: 60, metres: null, rest: null }
	];
	const list = repeatRows(repeats, [], 'speed');
	expect(list.title).toBe('Intervals');
	expect(list.rows.map(({ name, sub, seconds, value }) => [name, sub, seconds, value])).toEqual([
		['100 m', '0:20 rest', 100, 3.6],
		['Interval 2', null, 60, null]
	]);
	expect(list.rows[0].span).toEqual({ from: 0, to: 100 });
	expect(repeatRows(repeats, [summary(100, null)], 'hr').rows[0].value).toBe(150);
});
