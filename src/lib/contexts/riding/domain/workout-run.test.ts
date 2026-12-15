// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	advance,
	back,
	canErg,
	changeBias,
	extend,
	setErg,
	setPaused,
	skip,
	recordOf,
	startRun,
	view,
	type RunStep,
	type RunTarget,
	type WorkoutPlan,
	type WorkoutRun
} from './workout-run';

const none: RunTarget = { watts: null, percent: null, pace: null, hr: null };
const pct = (percent: number): RunTarget => ({ ...none, percent });
const step = (
	seconds: number,
	from: RunTarget,
	to = from,
	cadence: number | null = null
): RunStep => ({
	seconds,
	phase: 'main',
	from,
	to,
	cadence
});
const plan = (steps: RunStep[], ftp: number | null = 200): WorkoutPlan => ({
	workoutId: 'w',
	ftp,
	steps
});
const begin = (p: WorkoutPlan): WorkoutRun => {
	const result = startRun(p);
	if (!result.ok) throw new Error(result.error);
	return result.value;
};
const value = <T>(result: { ok: true; value: T } | { ok: false; error: string }): T => {
	if (!result.ok) throw new Error(result.error);
	return result.value;
};

describe('startRun', () => {
	it('refuses empty plans, zero-length steps and a non-positive FTP', () => {
		expect(startRun(plan([])).ok).toBe(false);
		expect(startRun(plan([step(0, pct(50))])).ok).toBe(false);
		expect(startRun(plan([step(60, pct(50))], 0)).ok).toBe(false);
	});

	it('turns ERG on only when every step resolves to watts', () => {
		expect(begin(plan([step(60, pct(50))])).erg).toBe(true);
		expect(begin(plan([step(60, pct(50))], null)).erg).toBe(false);
		expect(canErg(plan([step(60, { ...none, watts: 150 })], null))).toBe(true);
		expect(canErg(plan([step(60, { ...none, pace: 300 })]))).toBe(false);
	});
});

describe('targets', () => {
	it('resolves percent of FTP to whole watts', () => {
		const run = begin(plan([step(60, pct(75))]));
		expect(view(run).target).toEqual({ watts: 150, percent: 75, pace: null, hr: null });
	});

	it('keeps watts null without FTP instead of guessing', () => {
		expect(view(begin(plan([step(60, pct(75))], null))).target.watts).toBeNull();
	});

	it('interpolates ramps to reach the end value at the last second, then holds it', () => {
		let run = begin(plan([step(11, pct(50), pct(100))]));
		expect(view(run).target.watts).toBe(100);
		run = advance(run, 5);
		expect(view(run).target.watts).toBe(150);
		run = value(extend(run));
		run = advance(run, 30);
		expect(view(run).target.watts).toBe(200);
	});

	it('scales watts and percent by the intensity, within 75–125%', () => {
		let run = begin(plan([step(60, pct(100))]));
		run = value(changeBias(run, 5));
		expect(view(run).target).toMatchObject({ watts: 210, percent: 105 });
		expect(changeBias(run, 21).ok).toBe(false);
		expect(changeBias(run, -31).ok).toBe(false);
		expect(value(changeBias(run, 20)).bias).toBe(125);
		expect(value(changeBias(run, -30)).bias).toBe(75);
	});

	it('shows the next step and its target', () => {
		const run = begin(plan([step(60, pct(50)), step(120, pct(100), pct(100), 90)]));
		expect(view(run).next).toEqual({
			seconds: 120,
			target: { watts: 200, percent: 100, pace: null, hr: null },
			cadence: 90
		});
	});
});

describe('advance', () => {
	it('counts down and crosses into the next step with the overflow', () => {
		let run = begin(plan([step(10, pct(50)), step(10, pct(80))]));
		run = advance(run, 4);
		expect(view(run)).toMatchObject({ index: 0, remaining: 6, elapsed: 4, total: 20 });
		run = advance(run, 7.5);
		expect(view(run)).toMatchObject({ index: 1, remaining: 9, elapsed: 11.5 });
		expect(run.log).toEqual([
			{ index: 0, startedAt: 0, seconds: 10, extendedBy: 0, skipped: false }
		]);
	});

	it('crosses several steps after a long delay and finishes at the end', () => {
		let run = begin(plan([step(5, pct(50)), step(5, pct(60)), step(5, pct(70))]));
		run = advance(run, 30);
		expect(run.done).toBe(true);
		expect(run.log.map((entry) => entry.index)).toEqual([0, 1, 2]);
		expect(view(run)).toMatchObject({ remaining: 0, elapsed: 15, total: 15, next: null });
		expect(advance(run, 5)).toBe(run);
	});

	it('holds the workout clock while paused', () => {
		let run = setPaused(begin(plan([step(10, pct(50))])), true);
		run = advance(run, 5);
		expect(view(run)).toMatchObject({ elapsed: 0, paused: true });
		run = advance(setPaused(run, false), 2);
		expect(view(run).elapsed).toBe(2);
	});

	it('ignores non-positive and non-finite deltas', () => {
		const run = begin(plan([step(10, pct(50))]));
		expect(advance(run, 0)).toBe(run);
		expect(advance(run, -1)).toBe(run);
		expect(advance(run, Number.NaN)).toBe(run);
	});
});

describe('rider controls', () => {
	it('skips to the next step and logs the time actually ridden', () => {
		let run = advance(begin(plan([step(60, pct(50)), step(60, pct(80))])), 20);
		run = value(skip(run));
		expect(view(run)).toMatchObject({ index: 1, elapsed: 20, total: 80 });
		expect(run.log[0]).toMatchObject({ seconds: 20, skipped: true });
	});

	it('refuses a skip in the last three seconds of a step', () => {
		const run = advance(begin(plan([step(60, pct(50)), step(60, pct(80))])), 57);
		expect(skip(run)).toEqual({ ok: false, error: 'This step is about to end.' });
	});

	it('skipping the last step finishes the workout', () => {
		const run = value(skip(advance(begin(plan([step(60, pct(50))])), 10)));
		expect(run.done).toBe(true);
		expect(skip(run).ok).toBe(false);
		expect(back(run).ok).toBe(false);
		expect(extend(run).ok).toBe(false);
	});

	it('back restarts the step, or returns to the previous one right after a change', () => {
		let run = advance(begin(plan([step(10, pct(50)), step(60, pct(80))])), 30);
		run = value(back(run));
		expect(view(run)).toMatchObject({ index: 1, remaining: 60, elapsed: 10 });
		run = value(back(run));
		expect(view(run)).toMatchObject({ index: 0, remaining: 10, elapsed: 0 });
		expect(run.log).toEqual([]);
		run = value(back(run));
		expect(view(run).index).toBe(0);
	});

	it('extends the current step by a minute', () => {
		let run = advance(begin(plan([step(60, pct(50)), step(60, pct(80))])), 50);
		run = value(extend(run));
		expect(view(run)).toMatchObject({ remaining: 70, stepSeconds: 120, total: 180 });
		run = advance(run, 70);
		expect(run.log[0]).toMatchObject({ seconds: 120, extendedBy: 60 });
	});

	it('turns ERG off and on, but not on without watts', () => {
		const run = begin(plan([step(60, pct(50))]));
		expect(value(setErg(run, false)).erg).toBe(false);
		expect(setErg(begin(plan([step(60, pct(50))], null)), true).ok).toBe(false);
	});

	it('does not pause a finished workout', () => {
		const run = advance(begin(plan([step(5, pct(50))])), 5);
		expect(setPaused(run, true).paused).toBe(false);
	});
});

describe('ride record', () => {
	it('keeps the intensity history, one entry per second', () => {
		let run = begin(plan([step(60, pct(50))]));
		run = value(changeBias(run, 1));
		run = value(changeBias(run, 1));
		run = advance(run, 10);
		run = value(changeBias(run, -5));
		expect(run.intensity).toEqual([
			{ at: 0, bias: 102 },
			{ at: 10, bias: 97 }
		]);
	});

	it('records completed, skipped and unfinished laps with the targets given', () => {
		let run = begin(plan([step(10, pct(50)), step(60, pct(80)), step(60, pct(60))]));
		run = advance(run, 10);
		run = value(skip(advance(run, 20)));
		run = advance(run, 5);
		const record = recordOf(run, [100, null]);
		expect(record).toEqual({
			workoutId: 'w',
			ftp: 200,
			laps: [
				{ index: 0, startedAt: 0, seconds: 10, extendedBy: 0, status: 'completed' },
				{ index: 1, startedAt: 10, seconds: 20, extendedBy: 0, status: 'skipped' },
				{ index: 2, startedAt: 30, seconds: 5, extendedBy: 0, status: 'unfinished' }
			],
			intensity: [{ at: 0, bias: 100 }],
			targetWatts: [100, null]
		});
	});

	it('keeps the per-sample step indexes when given and omits them otherwise', () => {
		const run = advance(begin(plan([step(10, pct(50)), step(60, pct(80))])), 11);
		expect(recordOf(run, [100, 160], [0, 1]).steps).toEqual([0, 1]);
		expect(recordOf(run, [100, 160])).not.toHaveProperty('steps');
	});

	it('adds no unfinished lap at a step boundary or after the end', () => {
		const fresh = begin(plan([step(10, pct(50))]));
		expect(recordOf(fresh, []).laps).toEqual([]);
		const done = advance(fresh, 10);
		expect(recordOf(done, []).laps.map((lap) => lap.status)).toEqual(['completed']);
	});
});
