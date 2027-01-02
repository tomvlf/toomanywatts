// SPDX-License-Identifier: Apache-2.0
/**
 * Everything the riding screen shows for the state of a ride, as plain data: the label in the
 * middle of the record, the title and its line, the large figure, the figures row, the buttons
 * and the slider, and the one note line. The components only render this; the unit tests live
 * here. Missing values are `--`, never a guess.
 *
 * The words come from the message catalog, read inside each function body: these functions run
 * once per recorded second, never per animation frame.
 */

import { phrase } from '$lib/ui/phrases';
import { formatNumber } from '$lib/shared-kernel/format';
import { unitWords } from '$lib/shared-kernel/locale';
import { formatClock, formatMetres, formatPace } from '$lib/shared-kernel/units';
import type { IndoorControl } from '$lib/shared-kernel/sports';
import { elapsed } from '../cockpit';
import { messages } from '../messages';
import type { RunStep, RunView } from '../../application/use-cases/RunWorkout';
import type { CourseSnapshot } from '../../application/use-cases/RideCourse';
import type { ShiftingSnapshot } from '../../application/use-cases/RideShifting';
import type { StepRole } from '../../application/queries/workout-steps';
import { feelOf, type Slack } from './record';

/** A rounded reading without a unit, or `--` when it was not measured. */
const num = (value: number | null): string => (value === null ? '--' : String(Math.round(value)));

/** The note line: what it says, and whether it interrupts (role="alert") or waits (role="status"). */
export type Note = Readonly<{ text: string; alert: boolean }>;

/** Everything the note can draw on, already in the app's words. First match wins. */
export type NoteState = Readonly<{
	/** The session's error, with the GPS help appended outside. */
	error: string;
	/** The trainer refused a target, in today's words ("Trainer: …", "Shifting refused: …"). */
	trainer: string | null;
	/** An action was refused ("This step is about to end."); gone after the next action. */
	refused: string | null;
	/** The cadence bailout, of the workout or of virtual shifting. */
	bailout: 'workout' | 'gears' | null;
	/** Whether the phone does not know its position yet. */
	waitingGps: boolean;
	/** Whether the ride paused by itself. */
	autoPaused: boolean;
	/** A message about the workout. */
	workoutNotice: string;
	/** A message about the buttons on the handlebars. */
	controllerNotice: string;
	/** ERG is off in a workout. */
	ergOff: boolean;
	/** The end of the gears ("Lowest gear: there is no easier one."). */
	gearsEnd: string | null;
	/** The session's status line ("Accepted: ERG (W) 205"). */
	status: string;
}>;

/**
 * What the note line says, in the proposal's priority order: errors first, then refusals, the
 * bailout, GPS, the workout's and controller's notices, ERG off, and last the gears' end or the
 * session's status. Null when there is nothing to say.
 */
export function noteOf(s: NoteState): Note | null {
	const m = messages();
	if (s.error) return { text: phrase(s.error), alert: true };
	if (s.trainer) return { text: phrase(s.trainer), alert: true };
	if (s.refused) return { text: phrase(s.refused), alert: true };
	if (s.bailout === 'workout') return { text: m.note_low_cadence, alert: false };
	if (s.bailout === 'gears') return { text: m.note_pedal_resume, alert: false };
	if (s.waitingGps) return { text: m.note_waiting_gps, alert: false };
	if (s.autoPaused) return { text: m.note_auto_paused, alert: false };
	if (s.workoutNotice) return { text: phrase(s.workoutNotice), alert: false };
	if (s.controllerNotice) return { text: phrase(s.controllerNotice), alert: false };
	if (s.ergOff) return { text: m.note_erg_off, alert: false };
	if (s.gearsEnd) return { text: s.gearsEnd, alert: false };
	if (s.status) return { text: s.status, alert: false };
	return null;
}

/**
 * A trainer refusal in the app's words: the workout's or the course's trainer first, then
 * virtual shifting's. Null when no trainer refused anything.
 */
export function trainerRefusalOf(
	/** The state of the workout. */
	snapshot: { trainer: { error: string | null } } | null | undefined,
	/** The state of the road. */
	course: { trainer: { error: string | null } } | null | undefined,
	/** The state of the virtual gears. */
	shifting: { trainer: { error: string | null } } | null | undefined
): string | null {
	const m = messages();
	if (snapshot?.trainer.error) return m.trainer_refused(snapshot.trainer.error);
	if (course?.trainer.error) return m.trainer_refused(course.trainer.error);
	if (shifting?.trainer.error) return m.shifting_refused(shifting.trainer.error);
	return null;
}

/** The end of the gear table in words, or null while a shift is still possible. */
export function gearsEndOf(shifting: ShiftingSnapshot | null): string | null {
	if (!shifting?.limited) return null;
	const m = messages();
	return shifting.gear === 0 ? m.gears_lowest : m.gears_highest;
}

/** One button beside the large one, or the large one itself. */
export type Button = Readonly<{
	/** What the button does. */
	action:
		'back' | 'skip' | 'extend' | 'pause' | 'finish' | 'map' | 'easier' | 'harder' | 'less' | 'more';
	/** Visible text; empty for an icon-only button. */
	label: string;
	/** Accessible name, with the unit where a reading has one. */
	name: string;
	/** aria-keyshortcuts. */
	keys: string;
}>;

/** The slider under the buttons: the workout's intensity, the resistance when ERG is off, or the course's slope felt. */
export type Slider = Readonly<{
	/** What the slider changes. */
	action: 'intensity' | 'resistance' | 'slope';
	/** Its name on screen. */
	label: string;
	/** The lowest value. */
	min: number;
	/** The highest value. */
	max: number;
	/** The size of one step. */
	step: number;
	/** Null shows `--`: the trainer has not accepted a value yet. */
	value: number | null;
}>;

/** The label in the middle of the record. */
export type Label = Readonly<{
	/** The large text. */
	value: string;
	/** The small text below it. */
	sub: string;
	/** Whether the white target ring is drawn; the dial exists only with it. */
	ring: boolean;
}>;

/** One number in the row of figures. */
export type Figure = Readonly<{
	/** What it is. */
	label: string;
	/** The bare number on screen, or `--`; the prototype's figures row shows no units. */
	value: string;
	/** In the accessible name only, for screen readers; absent when nothing was measured. */
	unit?: string;
}>;

/** A rounded reading as a figure: the number on screen, the unit in its name for screen readers. */
function measured(label: string, value: number | null, unit: string): Figure {
	return value === null
		? { label, value: '--' }
		: { label, value: String(Math.round(value)), unit };
}

/** A speed's number and unit, or null when not measured. */
function speedParts(speedMps: number | null): { value: string; unit: string } | null {
	if (speedMps === null) return null;
	return { value: formatNumber(speedMps * 3.6, 1, true), unit: 'km/h' };
}

/** A speed as a figure: the number on screen, the unit in its name for screen readers. */
function speedFigure(label: string, speedMps: number | null): Figure {
	const parts = speedParts(speedMps);
	return parts ? { label, ...parts } : { label, value: '--' };
}

/** The pace a rower reads: minutes and seconds per 500 metres. */
function split(speedMps: number | null): string {
	return speedMps ? formatClock(500 / speedMps) : '--';
}

/** What a rower reads beside the watts: the split, the strokes per minute and the heart rate. */
function rowingFigures(s: {
	/** Metres per second, as the machine or the GPS measured it. */
	speedMps: number | null;
	/** Strokes per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
}): Figure[] {
	const m = messages();
	return [
		{ label: m.figure_split, value: split(s.speedMps) },
		measured(m.figure_strokes, s.cadence, 'spm'),
		measured(m.figure_heart, s.hr, 'bpm')
	];
}

/** The whole riding screen for one state of a ride. */
export type LiveView = Readonly<{
	/** What the middle of the record shows: the text label, or the ridden track outside. */
	middle: 'label' | 'map';
	/** The words in the middle. */
	label: Label;
	/** The title. */
	title: string;
	/** The line under the title; strong when it is the under/over judgement. */
	sub: string;
	/** Whether that line stands out. */
	subStrong: boolean;
	/** The large figure with its unit. */
	big: { value: string; unit: string };
	/** The row of figures. */
	figures: readonly Figure[];
	/** Beside the large button. */
	buttons: readonly Button[];
	/** The large button. */
	large: Button;
	/** The slider; null without one. */
	slider: Slider | null;
}>;

/** The state of a workout ride the view is computed from. */
export type WorkoutState = Readonly<{
	/** Running: pace and spm instead of watts and rpm. */
	pace: boolean;
	/** Rowing: a split and strokes beside the watts, and no speed. */
	rowing?: boolean;
	/** The state of the workout. */
	view: RunView;
	/** The workout's steps, for ramp wording and step roles; null when none were kept. */
	steps: readonly RunStep[] | null;
	/** What each step is. */
	roles: readonly StepRole[] | null;
	/** The reading in the label: mean power of the last seconds, or pace; null when not measured. */
	power: number | null;
	/** Metres per second. */
	speedMps: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Recorded seconds, for the ride time once the workout is over. */
	seconds: number;
	/** The resistance the trainer accepted while ERG is off; null until it did. */
	resistance: number | null;
}>;

/** A pace as riders say it on the cockpit: "5:10 /km". */
export function paceText(secondsPerKm: number): string {
	return formatPace(secondsPerKm).replace(` ${unitWords().perKm}`, ' /km');
}

/** A pace without its unit, for the label's large value; the sub names the unit: "5:10". */
function paceValue(secondsPerKm: number): string {
	return formatPace(secondsPerKm).replace(` ${unitWords().perKm}`, '');
}

/** A resolved target as the cockpit says it: "250 W", "65% FTP", "6:20 /km". */
export function targetText(target: RunView['target'], pace: boolean): string {
	const m = messages();
	if (target.watts !== null) return `${Math.round(target.watts)} W`;
	if (target.percent !== null) return `${target.percent}% ${pace ? m.threshold_word : m.ftp}`;
	if (target.pace !== null) return paceText(target.pace);
	if (target.hr !== null) return `${Math.round(target.hr)} bpm`;
	return '--';
}

/** The title of the current step: its role among the workout's intervals. */
export function stepTitle(roles: readonly StepRole[] | null, view: RunView): string {
	const m = messages();
	const role = roles?.[view.index];
	const work = roles?.filter((r) => r.kind === 'work').length ?? 0;
	if (!role || role.kind === 'unknown') return m.step_of(view.index + 1, view.count);
	if (role.kind === 'work') return m.interval_of(role.interval, work);
	if (role.kind === 'easy') return m.step_easy;
	if (role.kind === 'warmup') return m.warmup;
	return m.cooldown;
}

/** The line under the title: what comes next, or "then Finish" on the last step. */
function nextLine(view: RunView, steps: readonly RunStep[] | null, pace: boolean): string {
	const m = messages();
	if (!view.next) return m.then_finish;
	const step = steps?.[view.index + 1];
	if (
		step &&
		step.from.watts !== null &&
		step.to.watts !== null &&
		step.from.watts !== step.to.watts
	)
		return m.then_ramp(
			Math.round((step.from.watts * view.bias) / 100),
			Math.round((step.to.watts * view.bias) / 100)
		);
	return m.then_target(targetText(view.next.target, pace));
}

/** How far a running target still counts as on it: a third of the pace gap's 10%. */
export const paceSlack: Slack = (target) => target * 0.033;

/**
 * The riding screen for a workout ride: the label against its ring, the step's title and what
 * comes next (or how far under or over the rider is), the time left in the step, cadence, heart
 * and the time to go, the step buttons and the intensity slider. Once the workout is over the
 * large button is Finish and there are no step buttons or slider.
 */
export function workoutView(s: WorkoutState): LiveView {
	const m = messages();
	const { view } = s;
	const pace = s.pace;
	const cadenceUnit = pace ? 'spm' : 'rpm';
	/** The small numbers under the disc. */
	const figures = (): Figure[] =>
		s.rowing
			? rowingFigures(s)
			: [measured(m.figure_cadence, s.cadence, cadenceUnit), measured(m.figure_heart, s.hr, 'bpm')];

	if (view.done) {
		return {
			middle: 'label',
			label: {
				value: pace ? (s.speedMps ? paceValue(1000 / s.speedMps) : '--') : num(s.power),
				sub: pace ? m.min_km : m.watts,
				ring: false
			},
			title: m.workout_done,
			sub: m.keep_riding_or_finish,
			subStrong: false,
			big: { value: elapsed(s.seconds), unit: '' },
			figures: [...figures(), { label: m.figure_time, value: elapsed(s.seconds) }],
			buttons: [],
			large: { action: 'finish', label: m.finish, name: m.finish, keys: '' },
			slider: null
		};
	}

	// The label: the reading against the target, with a ring only while watts or pace are asked.
	const target = view.target;
	let label: Label;
	let feel: 'under' | 'on' | 'over' | null = null;
	let gap = 0;
	if (target.watts !== null) {
		label = {
			value: num(s.power),
			sub: `${m.of} ${Math.round(target.watts)} W`,
			ring: true
		};
		if (s.power !== null) {
			feel = feelOf({ value: s.power, target: target.watts });
			gap = Math.round(Math.abs(s.power - target.watts));
		}
	} else if (target.pace !== null && s.speedMps !== null && s.speedMps > 0) {
		const now = 1000 / s.speedMps;
		label = { value: paceValue(now), sub: `${m.of} ${paceText(target.pace)}`, ring: true };
		feel = feelOf({ value: now, target: target.pace }, paceSlack);
		gap = Math.round(Math.abs(now - target.pace));
	} else if (target.pace !== null) {
		label = { value: '--', sub: `${m.of} ${paceText(target.pace)}`, ring: true };
	} else if (target.percent !== null) {
		label = {
			value: num(s.power),
			sub: `${m.of} ${target.percent}% ${pace ? m.threshold_word : m.ftp}`,
			ring: false
		};
	} else if (pace) {
		// A running workout without a pace target still reads as pace; running has no power meter.
		label = { value: s.speedMps ? paceValue(1000 / s.speedMps) : '--', sub: m.min_km, ring: false };
	} else {
		label = { value: num(s.power), sub: m.watts, ring: false };
	}

	// The line under the title: the under/over judgement while there is a reading to judge,
	// otherwise what comes next.
	let sub = nextLine(view, s.steps, pace);
	let subStrong = false;
	if (feel === 'under' || feel === 'over') {
		subStrong = true;
		if (target.watts !== null) sub = `${gap} W ${m[feel]}`;
		else sub = `${formatClock(gap)} ${feel === 'under' ? m.faster : m.slower}`;
	}

	return {
		middle: 'label',
		label,
		title: stepTitle(s.roles, view),
		sub,
		subStrong,
		big: { value: elapsed(view.remaining), unit: '' },
		figures: [
			...figures(),
			{ label: m.figure_to_go, value: elapsed(Math.max(0, view.total - view.elapsed)) }
		],
		buttons: [
			{ action: 'back', label: '', name: m.back, keys: 'ArrowLeft' },
			{ action: 'skip', label: '', name: m.skip, keys: 'ArrowRight' },
			{ action: 'extend', label: m.plus_one_min, name: m.one_minute_more, keys: '+' }
		],
		large: { action: 'pause', label: m.pause, name: m.pause, keys: 'Space' },
		slider: workoutSlider(s)
	};
}

/**
 * The slider of a workout: its intensity while the watts are known, else the resistance the rider
 * sets. A rowing machine takes no resistance from the app, so without watts it has no slider.
 */
function workoutSlider({ view, rowing, resistance }: WorkoutState): Slider | null {
	const m = messages();
	if (view.erg)
		return {
			action: 'intensity',
			label: m.intensity,
			min: 75,
			max: 125,
			step: 1,
			value: view.bias
		};
	if (rowing) return null;
	return {
		action: 'resistance',
		label: m.resistance,
		min: 0,
		max: 100,
		step: 5,
		value: resistance
	};
}

/** A grade as the cockpit says it: "8.8%". */
export function gradeText(grade: number): string {
	return `${formatNumber(grade, 1)}%`;
}

/** A distance as the large figure: the number on screen, the unit small beside it. */
function distanceBig(metres: number): { value: string; unit: string } {
	const text = formatMetres(metres);
	const at = text.lastIndexOf(' ');
	return at < 0
		? { value: text, unit: '' }
		: { value: text.slice(0, at), unit: text.slice(at + 1) };
}

/** The state of a course ride the view is computed from. */
export type CourseState = Readonly<{
	/** Whether to show pace instead of watts. */
	pace: boolean;
	/** The state of the road. */
	snapshot: CourseSnapshot;
	/** The grade of the piece ahead; null at the end, so the line says "then Finish". */
	nextGrade: number | null;
	/** Virtual shifting beside the course; null without it. */
	shifting: ShiftingSnapshot | null;
	/** Watts. */
	power: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Metres per second. */
	speedMps: number | null;
	/** Seconds ridden. */
	seconds: number;
}>;

/**
 * The riding screen for a course: the power as plain watts, the grade under the rider as the
 * title with the next piece's grade below, the distance left large, cadence, heart and gear or
 * speed, the gear buttons with virtual shifting, and the slope-felt slider.
 */
export function courseView(s: CourseState): LiveView {
	const m = messages();
	const snap = s.snapshot;
	/** The small numbers under the disc. */
	const figures = (): Figure[] => [
		measured(m.figure_cadence, s.cadence, s.pace ? 'spm' : 'rpm'),
		measured(m.figure_heart, s.hr, 'bpm'),
		s.shifting
			? { label: m.figure_gear, value: s.shifting.label }
			: speedFigure(m.figure_speed, s.speedMps)
	];
	if (snap.done) {
		return {
			middle: 'label',
			label: { value: num(s.power), sub: m.watts, ring: false },
			title: m.course_done,
			sub: m.keep_riding_or_finish,
			subStrong: false,
			big: { value: elapsed(s.seconds), unit: '' },
			figures: figures(),
			buttons: [],
			large: { action: 'finish', label: m.finish, name: m.finish, keys: '' },
			slider: null
		};
	}
	return {
		middle: 'label',
		label: { value: num(s.power), sub: m.watts, ring: false },
		title: gradeText(snap.grade),
		sub: s.nextGrade === null ? m.then_finish : m.then_target(gradeText(s.nextGrade)),
		subStrong: false,
		big: distanceBig(Math.max(0, snap.lengthM - snap.distanceM)),
		figures: figures(),
		buttons: s.shifting
			? [
					{ action: 'easier', label: '', name: m.easier_gear, keys: 'ArrowDown' },
					{ action: 'harder', label: '', name: m.harder_gear, keys: 'ArrowUp' }
				]
			: [],
		large: { action: 'pause', label: m.pause, name: m.pause, keys: 'Space' },
		slider: {
			action: 'slope',
			label: m.slope_felt,
			min: 0,
			max: 100,
			step: 10,
			value: snap.difficulty
		}
	};
}

/** The state of a ride without a plan. */
export type FreeState = Readonly<{
	/** Whether to show pace instead of watts. */
	pace: boolean;
	/** Rowing: a split and strokes beside the watts, and no speed. */
	rowing?: boolean;
	/** Virtual shifting; null without it. */
	shifting: ShiftingSnapshot | null;
	/** The rider's own trainer control and the target the trainer accepted. */
	command: IndoorControl | null;
	/** What the trainer was asked for; null when nothing was. */
	target: number | null;
	/** Watts. */
	power: number | null;
	/** Metres per second. */
	speedMps: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** Seconds ridden. */
	seconds: number;
	/** Metres ridden. */
	distanceM: number | null;
}>;

/**
 * The riding screen for a ride without a plan: plain watts (pace when running), or the power
 * against the accepted ERG target with its ring and the under/over judgement; the distance
 * below "Free ride" (or "Free run"); the ride time large; the gear buttons with virtual
 * shifting, else the chosen control's less and more when one is set.
 */
export function freeView(s: FreeState): LiveView {
	const m = messages();
	const erg = !s.pace && s.command === 'erg' && s.target !== null;
	let label: Label;
	if (erg) label = { value: num(s.power), sub: `${m.of} ${s.target} W`, ring: true };
	else if (s.pace)
		label = {
			value: s.speedMps ? paceValue(1000 / s.speedMps) : '--',
			sub: m.min_km,
			ring: false
		};
	else label = { value: num(s.power), sub: m.watts, ring: false };

	// The line below the title: the distance, or the under/over judgement with a target.
	let sub = s.distanceM === null ? '--' : formatMetres(s.distanceM);
	let subStrong = false;
	if (erg && s.power !== null && s.target !== null) {
		const feel = feelOf({ value: s.power, target: s.target });
		if (feel !== 'on') {
			sub = `${Math.round(Math.abs(s.power - s.target))} W ${m[feel]}`;
			subStrong = true;
		}
	}

	const buttons: Button[] = s.shifting
		? [
				{ action: 'easier', label: '', name: m.easier_gear, keys: 'ArrowDown' },
				{ action: 'harder', label: '', name: m.harder_gear, keys: 'ArrowUp' }
			]
		: s.command
			? [
					{ action: 'less', label: '', name: m.less, keys: '-' },
					{ action: 'more', label: '', name: m.more, keys: '+' }
				]
			: [];

	return {
		middle: 'label',
		label,
		title: s.rowing ? m.free_row : s.pace ? m.free_run : m.free_ride,
		sub,
		subStrong,
		big: { value: elapsed(s.seconds), unit: '' },
		figures: s.rowing
			? rowingFigures(s)
			: [
					measured(m.figure_cadence, s.cadence, s.pace ? 'spm' : 'rpm'),
					measured(m.figure_heart, s.hr, 'bpm'),
					s.shifting
						? { label: m.figure_gear, value: s.shifting.label }
						: speedFigure(m.figure_speed, s.speedMps)
				],
		buttons,
		large: { action: 'pause', label: m.pause, name: m.pause, keys: 'Space' },
		slider: null
	};
}

/** The state of an outside ride, where the app cannot know the road ahead. */
export type OutsideState = Readonly<{
	/** Whether to show pace instead of watts. */
	pace: boolean;
	/** Rowing: a split and strokes beside the watts, and no speed. */
	rowing?: boolean;
	/** Watts. */
	power: number | null;
	/** Metres per second. */
	speedMps: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
	/** The grade under the rider, from the newest sample; null when unknown. */
	grade: number | null;
	/** Seconds ridden. */
	seconds: number;
	/** Metres ridden. */
	distanceM: number | null;
}>;

/**
 * The riding screen outside: the ridden track in the label (the component draws it), "Outside"
 * with the grade and distance below, the speed (pace when running) large, power or cadence,
 * heart and time, and the Map button beside Pause.
 */
export function outsideView(s: OutsideState): LiveView {
	const m = messages();
	const grade = s.grade === null ? '--' : gradeText(s.grade);
	const distance = s.distanceM === null ? '--' : formatMetres(s.distanceM);
	// The large figure: the speed, or the pace when running, its unit small beside it.
	const big = s.rowing
		? { value: split(s.speedMps), unit: s.speedMps ? m.figure_split : '' }
		: s.pace
			? s.speedMps
				? { value: paceValue(1000 / s.speedMps), unit: m.per_km }
				: { value: '--', unit: '' }
			: (speedParts(s.speedMps) ?? { value: '--', unit: '' });
	return {
		middle: 'map',
		label: { value: '', sub: '', ring: false },
		title: m.outside,
		// Water is flat.
		sub: s.rowing ? distance : `${grade}, ${distance}`,
		subStrong: false,
		big,
		figures: [
			s.rowing
				? measured(m.figure_strokes, s.cadence, 'spm')
				: s.pace
					? measured(m.figure_cadence, s.cadence, 'spm')
					: measured(m.figure_power, s.power, 'W'),
			measured(m.figure_heart, s.hr, 'bpm'),
			{ label: m.figure_time, value: elapsed(s.seconds) }
		],
		buttons: [{ action: 'map', label: '', name: m.map, keys: '' }],
		large: { action: 'pause', label: m.pause, name: m.pause, keys: 'Space' },
		slider: null
	};
}
