// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { lapRows, lapsTakeaway, previousPower, targetLabel } from './laps';
import type { RunStep, RunTarget, WorkoutLap } from '../../../riding/application/dto';

const target = (watts: number | null, percent: number | null = null): RunTarget => ({
	watts,
	percent,
	pace: null,
	hr: null
});
const step = (phase: RunStep['phase'], seconds: number, from: RunTarget, to = from): RunStep => ({
	phase,
	seconds,
	from,
	to,
	cadence: null
});
const lap = (
	index: number,
	seconds: number,
	status: WorkoutLap['status'] = 'completed'
): WorkoutLap => ({
	index,
	startedAt: 0,
	seconds,
	extendedBy: 0,
	status
});
const stats = (seconds: number, avgPower: number | null, avgTarget: number | null) => ({
	seconds,
	avgPower,
	maxPower: avgPower,
	avgHr: 140.4,
	avgCadence: null,
	avgTarget,
	powerCoverage: 1
});

const steps = [
	step('warmup', 300, target(100), target(150)),
	step('main', 600, target(250)),
	step('cooldown', 300, target(null, 50))
];

it('labels constant, ramp, percent and missing targets', () => {
	expect(targetLabel(target(250), target(250))).toBe('250 W');
	expect(targetLabel(target(100), target(150))).toBe('100-150 W');
	expect(targetLabel(target(null, 60), target(null, 60))).toBe('60% FTP');
	expect(targetLabel(target(null), target(null))).toBe('--');
	expect(targetLabel(target(null, 50), target(null, 100), 200)).toBe('100-200 W');
});

it('labels a pace target as minutes per kilometre, then heart rate', () => {
	const pace = (secondsPerKm: number): RunTarget => ({
		watts: null,
		percent: null,
		pace: secondsPerKm,
		hr: null
	});
	expect(targetLabel(pace(300), pace(300))).toBe('5:00 min/km');
	const hr = (beats: number): RunTarget => ({
		watts: null,
		percent: null,
		pace: null,
		hr: beats
	});
	expect(targetLabel(hr(150), hr(150))).toBe('150 bpm');
});

it('joins laps with prescribed steps and measured stats, keeping gaps as null', () => {
	const rows = lapRows([lap(0, 300), lap(1, 420, 'skipped'), lap(2, 10, 'unfinished')], steps, [
		stats(300, 124.6, 125),
		stats(420, 240, 250),
		null
	]);
	expect(rows.map((row) => [row.step, row.prescribed, row.power, row.ofTarget, row.hr])).toEqual([
		['1 Warm-up', '5:00 at 100-150 W', 125, 100, 140],
		['2 Work', '10:00 at 250 W', 240, 96, 140],
		['3 Cool-down', '5:00 at 50% FTP', null, null, null]
	]);
	expect(rows[1]).toMatchObject({ status: 'skipped', ridden: 420, work: true });
	// A workout deleted since keeps its laps with unknown prescriptions.
	expect(lapRows([lap(4, 60)], null, null)[0]).toMatchObject({
		step: '5',
		prescribed: '--',
		power: null
	});
});

it('summarizes completion and time-weighted work compliance', () => {
	const laps = [lap(0, 300), lap(1, 600), lap(2, 300, 'skipped')];
	expect(lapsTakeaway(laps, [stats(300, 120, 125), stats(600, 245, 250), null], steps)).toBe(
		'2 of 3 steps completed, 1 skipped. Work steps averaged 98% of their targets.'
	);
	expect(lapsTakeaway([lap(0, 300)], null, steps)).toBe('1 of 1 step completed.');
});

it('matches each lap with the same step of the earlier ride, repeats in order', () => {
	const now = [lap(0, 300), lap(1, 60), lap(1, 60), lap(2, 300)];
	const before = {
		laps: [lap(0, 300), lap(1, 60), lap(1, 60)],
		stats: [stats(300, 120.4, 125), stats(60, 300, 300), null]
	};
	expect(previousPower(now, before)).toEqual([120, 300, null, null]);
	// An earlier ride saved before per-sample steps were kept has nothing to compare.
	expect(previousPower(now, { laps: before.laps, stats: null })).toEqual([null, null, null, null]);
	expect(previousPower(now, null)).toEqual([null, null, null, null]);
	expect(lapRows(now, steps, null, null, before).map((row) => row.before)).toEqual([
		120,
		300,
		null,
		null
	]);
});
