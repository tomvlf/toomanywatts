// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { RunStep, RunView } from '../../application/use-cases/RunWorkout';
import type { StepRole } from '../../application/queries/workout-steps';
import {
	noteOf,
	paceSlack,
	paceText,
	stepTitle,
	targetText,
	workoutView,
	type NoteState,
	type WorkoutState
} from './live-view';

type ResolvedTarget = RunView['target'];

const target = (over: Partial<ResolvedTarget> = {}): ResolvedTarget => ({
	watts: null,
	percent: null,
	pace: null,
	hr: null,
	...over
});

const step = (over: Partial<RunStep> = {}): RunStep => ({
	seconds: 300,
	phase: 'main',
	from: target({ watts: 250 }),
	to: target({ watts: 250 }),
	cadence: null,
	...over
});

const view = (over: Partial<RunView> = {}): RunView => ({
	index: 3,
	count: 9,
	phase: 'main',
	remaining: 154,
	inStep: 146,
	stepSeconds: 300,
	elapsed: 1746,
	total: 3360,
	durations: [600, 300, 300, 300, 300, 300, 300, 300, 600],
	target: target({ watts: 250 }),
	cadence: null,
	next: { seconds: 300, target: target({ watts: 125 }), cadence: null },
	bias: 1,
	erg: true,
	paused: false,
	done: false,
	...over
});

const roles = (): StepRole[] => [
	{ kind: 'warmup', interval: null },
	{ kind: 'work', interval: 1 },
	{ kind: 'easy', interval: null },
	{ kind: 'work', interval: 2 },
	{ kind: 'easy', interval: null },
	{ kind: 'work', interval: 3 },
	{ kind: 'easy', interval: null },
	{ kind: 'work', interval: 4 },
	{ kind: 'cooldown', interval: null }
];

const state = (over: Partial<WorkoutState> = {}): WorkoutState => ({
	pace: false,
	view: view(),
	steps: [
		step({ phase: 'warmup', from: target({ watts: 100 }), to: target({ watts: 100 }) }),
		step(),
		step({ from: target({ watts: 125 }), to: target({ watts: 125 }) }),
		step(),
		step({ from: target({ watts: 125 }), to: target({ watts: 125 }) }),
		step(),
		step({ from: target({ watts: 125 }), to: target({ watts: 125 }) }),
		step(),
		step({ phase: 'cooldown', from: target({ watts: 100 }), to: target({ watts: 100 }) })
	],
	roles: roles(),
	power: 249,
	speedMps: null,
	cadence: 88,
	hr: 152,
	seconds: 1746,
	resistance: null,
	...over
});

const quiet: NoteState = {
	error: '',
	trainer: null,
	refused: null,
	bailout: null,
	waitingGps: false,
	autoPaused: false,
	workoutNotice: '',
	controllerNotice: '',
	ergOff: false,
	gearsEnd: null,
	status: ''
};

describe('noteOf', () => {
	it('is null when there is nothing to say', () => {
		expect(noteOf(quiet)).toBeNull();
	});

	it('puts the session error first, as an alert', () => {
		expect(noteOf({ ...quiet, error: 'Heart strap lost', status: 'Accepted: ERG (W) 205' })).toEqual({
			text: 'Heart strap lost',
			alert: true
		});
	});

	it('puts a trainer refusal before an action refusal, both alerts', () => {
		const note = noteOf({ ...quiet, trainer: 'Trainer: busy', refused: 'This step is about to end.' });
		expect(note).toEqual({ text: 'Trainer: busy', alert: true });
		expect(noteOf({ ...quiet, refused: 'This step is about to end.' })).toEqual({
			text: 'This step is about to end.',
			alert: true
		});
	});

	it('says the bailout in the workout’s and the gears’ words, as a status', () => {
		expect(noteOf({ ...quiet, bailout: 'workout' })).toEqual({
			text: 'Low cadence: light resistance until you pedal above 60 rpm.',
			alert: false
		});
		expect(noteOf({ ...quiet, bailout: 'gears' })).toEqual({
			text: 'Pedal ≥ 60 rpm to resume ERG',
			alert: false
		});
	});

	it('reports waiting for GPS and auto-pause before the notices', () => {
		expect(noteOf({ ...quiet, waitingGps: true, workoutNotice: 'Workout paused.' })).toEqual({
			text: 'Waiting for GPS',
			alert: false
		});
		expect(noteOf({ ...quiet, autoPaused: true })).toEqual({ text: 'Auto-paused', alert: false });
	});

	it('prefers the workout notice over the controller notice', () => {
		expect(
			noteOf({ ...quiet, workoutNotice: 'Workout complete.', controllerNotice: 'Shifted up.' })
		).toEqual({ text: 'Workout complete.', alert: false });
		expect(noteOf({ ...quiet, controllerNotice: 'Shifted up.' })).toEqual({
			text: 'Shifted up.',
			alert: false
		});
	});

	it('says ERG off before the gears’ end and the status, which come last', () => {
		expect(noteOf({ ...quiet, ergOff: true, status: 'Accepted: ERG (W) 205' })).toEqual({
			text: 'ERG off: you set the resistance.',
			alert: false
		});
		expect(
			noteOf({ ...quiet, gearsEnd: 'Lowest gear: there is no easier one.', status: 'Accepted' })
		).toEqual({ text: 'Lowest gear: there is no easier one.', alert: false });
		expect(noteOf({ ...quiet, status: 'Accepted: ERG (W) 205' })).toEqual({
			text: 'Accepted: ERG (W) 205',
			alert: false
		});
	});
});

describe('paceText and targetText', () => {
	it('says a pace as “5:10 /km”', () => {
		expect(paceText(310)).toBe('5:10 /km');
	});

	it('says each kind of target', () => {
		expect(targetText(target({ watts: 250.4 }), false)).toBe('250 W');
		expect(targetText(target({ percent: 65 }), false)).toBe('65% FTP');
		expect(targetText(target({ percent: 65 }), true)).toBe('65% threshold');
		expect(targetText(target({ pace: 380 }), false)).toBe('6:20 /km');
		expect(targetText(target({ hr: 145 }), false)).toBe('145 bpm');
		expect(targetText(target(), false)).toBe('--');
	});
});

describe('stepTitle', () => {
	it('names the interval and the whole set', () => {
		expect(stepTitle(roles(), view({ index: 3 }))).toBe('Interval 2 of 4');
		expect(stepTitle(roles(), view({ index: 1 }))).toBe('Interval 1 of 4');
	});

	it('names easy, warm-up and cool-down steps', () => {
		expect(stepTitle(roles(), view({ index: 2 }))).toBe('Easy');
		expect(stepTitle(roles(), view({ index: 0 }))).toBe('Warm-up');
		expect(stepTitle(roles(), view({ index: 8 }))).toBe('Cool-down');
	});

	it('falls back to step numbers without roles', () => {
		expect(stepTitle(null, view({ index: 3, count: 9 }))).toBe('Step 4 of 9');
	});
});

describe('workoutView', () => {
	it('shows the power against its ring, the step and what comes next', () => {
		const v = workoutView(state());
		expect(v.label).toEqual({ value: '249', sub: 'of 250 W', ring: true });
		expect(v.title).toBe('Interval 2 of 4');
		expect(v.sub).toBe('then 125 W');
		expect(v.subStrong).toBe(false);
		expect(v.big).toEqual({ value: '2:34', unit: '' });
		expect(v.figures).toEqual([
			{ label: 'Cadence', value: '88 rpm' },
			{ label: 'Heart', value: '152 bpm' },
			{ label: 'To go', value: '26:54' }
		]);
		expect(v.large).toEqual({ action: 'pause', label: 'Pause', name: 'Pause', keys: 'Space' });
		expect(v.buttons.map((b) => b.name)).toEqual(['Back', 'Skip', 'One minute more']);
		expect(v.slider).toEqual({
			action: 'intensity',
			label: 'Intensity',
			min: 75,
			max: 125,
			step: 1,
			value: 1
		});
	});

	it('judges under and over in bold white, with at least 8 W of slack', () => {
		const under = workoutView(state({ power: 216 }));
		expect(under.sub).toBe('34 W under');
		expect(under.subStrong).toBe(true);
		const over = workoutView(state({ power: 274 }));
		expect(over.sub).toBe('24 W over');
		// Within the slack of max(8, 5%): 250 ± 12.5 W counts as on target.
		expect(workoutView(state({ power: 240 })).sub).toBe('then 125 W');
		expect(workoutView(state({ power: 240 })).subStrong).toBe(false);
	});

	it('never judges a missing reading', () => {
		const v = workoutView(state({ power: null }));
		expect(v.label.value).toBe('--');
		expect(v.sub).toBe('then 125 W');
		expect(v.subStrong).toBe(false);
	});

	it('says “then Finish” on the last step', () => {
		const v = workoutView(state({ view: view({ index: 8, next: null }) }));
		expect(v.sub).toBe('then Finish');
	});

	it('names a ramp next with both ends, the intensity applied', () => {
		const steps = state().steps!.slice();
		steps[4] = step({
			from: target({ watts: 150 }),
			to: target({ watts: 125 })
		});
		const v = workoutView(state({ steps, view: view({ bias: 1.1 }) }));
		expect(v.sub).toBe('then 165 to 138 W');
	});

	it('shows a percentage target without a ring when there are no watts', () => {
		const v = workoutView(
			state({ view: view({ target: target({ percent: 50 }), next: { seconds: 300, target: target({ percent: 65 }), cadence: null } }) })
		);
		expect(v.label).toEqual({ value: '249', sub: 'of 50% FTP', ring: false });
		expect(v.sub).toBe('then 65% FTP');
	});

	it('shows no target at all as plain watts, with no judgement', () => {
		const v = workoutView(state({ view: view({ target: target(), next: null }) }));
		expect(v.label).toEqual({ value: '249', sub: 'watts', ring: false });
		expect(v.sub).toBe('then Finish');
		expect(v.subStrong).toBe(false);
	});

	it('shows a running target as pace, judged in pace seconds', () => {
		const v = workoutView(
			state({
				pace: true,
				speedMps: 1000 / 295,
				view: view({
					target: target({ pace: 310 }),
					next: { seconds: 300, target: target({ pace: 380 }), cadence: null }
				})
			})
		);
		expect(v.label).toEqual({ value: '4:55 /km', sub: 'of 5:10 /km', ring: true });
		// 15 s/km faster than asked, beyond the 3.3% slack (~10 s): judged.
		expect(v.sub).toBe('0:15 faster');
		expect(v.subStrong).toBe(true);
		expect(v.figures[0]).toEqual({ label: 'Cadence', value: '88 spm' });
	});

	it('calls a running ride slower when the pace is over the target', () => {
		const v = workoutView(
			state({
				pace: true,
				speedMps: 1000 / 330,
				view: view({ target: target({ pace: 310 }) })
			})
		);
		expect(v.sub).toBe('0:20 slower');
	});

	it('leaves a pace within the slack unjudged', () => {
		const v = workoutView(
			state({
				pace: true,
				speedMps: 1000 / 302,
				view: view({
					target: target({ pace: 310 }),
					next: { seconds: 300, target: target({ pace: 380 }), cadence: null }
				})
			})
		);
		expect(v.sub).toBe('then 6:20 /km');
		expect(v.subStrong).toBe(false);
	});

	it('leaves the pace unjudged while there is no speed', () => {
		const v = workoutView(
			state({ pace: true, speedMps: null, view: view({ target: target({ pace: 310 }) }) })
		);
		expect(v.label).toEqual({ value: '--', sub: 'of 5:10 /km', ring: true });
		expect(v.subStrong).toBe(false);
	});

	it('turns the slider into Resistance when ERG is off, `--` until accepted', () => {
		const v = workoutView(state({ view: view({ erg: false }) }));
		expect(v.slider).toEqual({
			action: 'resistance',
			label: 'Resistance',
			min: 0,
			max: 100,
			step: 5,
			value: null
		});
		expect(workoutView(state({ view: view({ erg: false }), resistance: 40 })).slider?.value).toBe(40);
	});

	it('shows missing cadence and heart as `--` with their labels', () => {
		const v = workoutView(state({ cadence: null, hr: null }));
		expect(v.figures[0]).toEqual({ label: 'Cadence', value: '--' });
		expect(v.figures[1]).toEqual({ label: 'Heart', value: '--' });
	});

	it('once the workout is over: ride time large, Finish, no step buttons or slider', () => {
		const v = workoutView(state({ view: view({ done: true }), seconds: 3600 }));
		expect(v.label).toEqual({ value: '249', sub: 'watts', ring: false });
		expect(v.title).toBe('Workout done');
		expect(v.sub).toBe('Keep riding or finish');
		expect(v.big).toEqual({ value: '1:00:00', unit: '' });
		expect(v.figures).toEqual([
			{ label: 'Cadence', value: '88 rpm' },
			{ label: 'Heart', value: '152 bpm' },
			{ label: 'Time', value: '1:00:00' }
		]);
		expect(v.buttons).toEqual([]);
		expect(v.large).toEqual({ action: 'finish', label: 'Finish', name: 'Finish', keys: '' });
		expect(v.slider).toBeNull();
	});
});

describe('paceSlack', () => {
	it('is a third of the pace gap’s 10%', () => {
		expect(paceSlack(300)).toBeCloseTo(9.9);
	});
});
