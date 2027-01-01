// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out what a workout asks at every second, and in which training zone that is. Zones run from
 * 1, very easy, to 7, a sprint.
 */

import type { SportDescriptor, SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	StepTarget,
	SwfIntensity,
	SwfItem,
	SwfValue,
	SwfWorkout,
	Workout,
	WorkoutStep
} from '../model';
import { distanceStepSeconds, isDistanceStep } from './distance';

/** Training zone Z1..Z7, counted from the sport's zone floors; unzoned seconds stay null. */
export type Zone = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** The part of a workout a step belongs to. */
export type ProfilePhase = 'warmup' | 'main' | 'cooldown';
/** Display axis of the sampled series, resolved from the prescribed targets and known thresholds. */
export type ProfileAxis = 'watts' | 'percent' | 'pace' | 'hr';

/** The prescribed target of one second: at most one field is set, never zero-filled. */
export type ProfileTarget = Readonly<{
	/** Watts; null when the step does not ask for power. */
	watts: number | null;
	/** % of threshold power (ride) or threshold speed (run). */
	percent: number | null;
	/** Seconds per kilometre; faster is numerically smaller, so the chart axis is inverted. */
	pace: number | null;
	/** Heartbeats per minute; null when the step does not ask for a heart rate. */
	hr: number | null;
	/** Prescribed cycling rpm, or null when the step is self-selected or has no value. */
	cadence?: number | null;
}>;

/** One sampled second of the target series. `value` is resolved on the profile's axis. */
export type ProfileSample = Readonly<{
	/** Seconds from the start. */
	t: number;
	/** What is asked. */
	target: ProfileTarget;
	/** The same on the scale of the chart; null leaves a gap. */
	value: number | null;
	/** The training zone; null when unknown. */
	zone: Zone | null;
}>;

/** One prescribed source step on the time line, for tiles and step blocks. */
export type ProfileSegment = Readonly<{
	/** The first second. */
	start: number;
	/** The second at which it ends. */
	end: number;
	/** The part of the workout it belongs to. */
	phase: ProfilePhase;
	/** Turns of the pedals, or steps, per minute; null when free. */
	cadence?: number | null;
	/** Targets at the segment's first and last second; equal for constant blocks, sloped for ramps. */
	from: ProfileTarget;
	/** The target at the last second. */
	to: ProfileTarget;
	/** The same endpoints resolved on the display axis; null seconds stay gaps. */
	fromValue: number | null;
	/** The last target on the scale of the chart. */
	toValue: number | null;
	/** Zone of the segment's most intense endpoint. */
	zone: Zone | null;
	/** Distance of a swim effort; null for a step measured in time. */
	metres?: number | null;
	/** Whether this segment is rest between swim efforts. */
	rest?: boolean;
}>;

/** Zone band edges in axis units; the top band's `to` is open-ended (null). */
export type ProfileBand = Readonly<{ zone: Zone; from: number; to: number | null }>;

/** A workout as a chart draws it: second-by-second targets, segments and zone bands. */
export type WorkoutProfile = Readonly<{
	/** What the chart's scale is in. */
	axis: ProfileAxis;
	/** The total length in seconds. */
	seconds: number;
	/** The target of every second. */
	samples: readonly ProfileSample[];
	/** The steps. */
	segments: readonly ProfileSegment[];
	/** The zones as horizontal bands. */
	bands: readonly ProfileBand[];
}>;

/** Athlete thresholds used to resolve the display axis; missing values stay honest, never guessed. */
export type ProfileThresholds = Readonly<{ ftp: number | null; paceSeconds?: number | null }>;

/**
 * Zone floors as % of threshold, lower bounds of Z2..Z7. They match the calibrated index:
 * Coggan %FTP bands for rides, narrower speed bands for runs.
 */
const RIDE_ZONE_FLOORS = [55, 76, 91, 106, 121, 151] as const;
/** The same limits for running, in % of threshold speed. */
const RUN_ZONE_FLOORS = [78, 88, 95, 101, 107, 116] as const;
/** Zone floors as % of threshold for a sport unit; exported for outline drawing. */
export const zoneFloors = (unit: 'watts' | 'pace') =>
	unit === 'watts' ? RIDE_ZONE_FLOORS : RUN_ZONE_FLOORS;

/** Zone Z1..Z7 for a % of threshold value, from the sport's floors. */
export function zoneOfPercent(percent: number | null, floors: readonly number[]): Zone | null {
	if (percent === null) return null;
	return Math.min(7, 1 + floors.filter((floor) => percent >= floor).length) as Zone;
}
/** Structural limits mirrored from the SWF interchange schema so unvalidated input cannot explode. */
const MAX_DEPTH = 4;
/** A group may repeat at most this often. */
const MAX_REPEAT = 100;

/** The sports of the format, and whether their steps are measured in watts. */
const WATTS_SPORTS: Readonly<Record<SwfWorkout['sport'], boolean>> = {
	cycling: true,
	running: false,
	swimming: false,
	rowing: true
};
/** The format's name for the sports that need more than their unit to be told apart. */
const FORMAT_SPORT: Readonly<Partial<Record<SportId, SwfWorkout['sport']>>> = {
	swim: 'swimming',
	row: 'rowing'
};

/** A second that asks nothing. */
const emptyTarget: ProfileTarget = {
	watts: null,
	percent: null,
	pace: null,
	hr: null,
	cadence: null
};
/** Whether a value is a real number above zero. */
const positive = (value: number | null | undefined) =>
	value !== null && value !== undefined && Number.isFinite(value) && value > 0;
/** The percentage in a value; null when it is an absolute number. */
const percentOf = (value: SwfValue) =>
	typeof value === 'number' || !positive(value.percent) ? null : value.percent;
/** The absolute number in a value; null when it is a percentage. */
const absoluteOf = (value: SwfValue) =>
	typeof value === 'number' && positive(value) ? value : null;

/** Zone of a prescribed target; absolute watts need the athlete FTP, pace and HR stay unzoned. */
function zoneOfTarget(
	target: ProfileTarget,
	unit: 'watts' | 'pace',
	ftp: number | null
): Zone | null {
	if (target.percent !== null) return zoneOfPercent(target.percent, zoneFloors(unit));
	if (target.watts !== null && positive(ftp))
		return zoneOfPercent((target.watts / (ftp as number)) * 100, zoneFloors(unit));
	return null;
}

/** Both endpoints of an intensity in one target kind, or null when it is uninterpretable. */
type ResolvedIntensity = Readonly<{
	/** What is measured. */
	kind: keyof ProfileTarget;
	/** The first and the last value. */
	pair: readonly [number, number];
	/** Whether it rises or falls slowly. */
	ramp: boolean;
}>;

/**
 * Resolve one SWF intensity to a target kind and its endpoints. Ranges prescribe their midpoint
 * and only ramps change over time; ramps mixing a relative with an absolute endpoint, relative
 * heart rates and RPE targets stay unprescribed rather than approximated. Absolute speed is
 * metres per second (SWF) and is carried as seconds per kilometre.
 */
function resolveIntensity(
	intensity: SwfIntensity,
	unit: 'watts' | 'pace'
): ResolvedIntensity | null {
	// Power targets belong to rides, speed targets to runs; a foreign quantity stays unprescribed.
	if (intensity.quantity === 'power' && unit !== 'watts') return null;
	if (intensity.quantity === 'speed' && unit !== 'pace') return null;
	const ramp = intensity.type === 'ramp';
	const [from, to] =
		intensity.type === 'constant'
			? ([intensity.value, intensity.value] as const)
			: intensity.type === 'range'
				? ([intensity.min, intensity.max] as const)
				: ([intensity.start, intensity.end] as const);
	/** The start and end value of a step; null when one of them is missing. */
	const pair = (read: (value: SwfValue) => number | null, kind: keyof ProfileTarget) => {
		const a = read(from);
		const b = read(to);
		return a !== null && b !== null ? { kind, pair: [a, b] as const, ramp } : null;
	};
	switch (intensity.quantity) {
		case 'power':
			return pair(absoluteOf, 'watts') ?? pair(percentOf, 'percent');
		case 'speed':
			return (
				pair((value) => {
					const metresPerSecond = absoluteOf(value);
					return metresPerSecond === null ? null : 1000 / metresPerSecond;
				}, 'pace') ?? pair(percentOf, 'percent')
			);
		case 'heart_rate':
			return pair(absoluteOf, 'hr');
		default:
			return null;
	}
}

/** Interpolate one resolved pair at a second of the step; ranges prescribe their midpoint. */
function sampleValue(resolved: ResolvedIntensity, second: number, seconds: number) {
	const [from, to] = resolved.pair;
	return resolved.ramp ? from + ((to - from) * (second + 0.5)) / seconds : (from + to) / 2;
}

/** The target at one second of a step. */
const targetAt = (
	resolved: ResolvedIntensity | null,
	second: number,
	seconds: number,
	cadence: number | null
): ProfileTarget =>
	resolved === null
		? { ...emptyTarget, cadence }
		: { ...emptyTarget, cadence, [resolved.kind]: sampleValue(resolved, second, seconds) };

/** The harder of two zones. */
function maxZone(a: Zone | null, b: Zone | null): Zone | null {
	if (a === null) return b;
	if (b === null) return a;
	return Math.max(a, b) as Zone;
}

/** One step after all repeats are written out. */
type FlatStep = Readonly<{
	/** The part of the workout it belongs to. */
	phase: ProfilePhase;
	/** How long, in seconds. */
	seconds: number;
	/** How hard; null when nothing is asked. */
	intensity: SwfIntensity | null;
	/** Turns of the pedals, or steps, per minute; null when free. */
	cadence: number | null;
	/** Distance of a swim effort; null for a step measured in time. */
	metres?: number | null;
	/** Whether this is rest between swim efforts. */
	rest?: boolean;
}>;

/** Expand sections and repeats into timed steps. Distance volumes and bad structure fail honestly. */
function flattenItems(
	items: readonly SwfItem[],
	phase: ProfilePhase,
	depth: number,
	out: FlatStep[],
	options: Readonly<{ sport: SwfWorkout['sport']; paceSeconds?: number | null }>
): string | null {
	if (depth > MAX_DEPTH) return 'Workout structure is nested too deeply.';
	for (const item of items) {
		if (item.type === 'section') {
			const error = flattenItems(item.content, item.phase, depth + 1, out, options);
			if (error) return error;
		} else if (item.type === 'repeat') {
			if (!Number.isInteger(item.count) || item.count < 1 || item.count > MAX_REPEAT)
				return 'Repeat counts must be whole numbers between 1 and 100.';
			for (let round = 0; round < item.count; round++) {
				const error = flattenItems(item.content, phase, depth + 1, out, options);
				if (error) return error;
			}
		} else if (item.type === 'step') {
			if (item.volume?.quantity === 'distance') {
				if (options.sport !== 'swimming') return 'Distance steps are only available for swimming.';
				if (!item.intensity || item.intensity.type === 'ramp')
					return 'Swim distance steps need a constant or range speed target.';
				const intensity = item.intensity;
				const from = percentOf(intensity.type === 'constant' ? intensity.value : intensity.min);
				const to = percentOf(intensity.type === 'constant' ? intensity.value : intensity.max);
				const percent = from === null || to === null ? null : (from + to) / 2;
				const seconds = distanceStepSeconds(
					{ metres: item.volume.value, percent: percent ?? NaN },
					options.paceSeconds
				);
				if (seconds === null) return 'Distance steps need a CSS threshold and relative speed.';
				out.push({
					phase,
					seconds: Math.max(1, Math.round(seconds)),
					intensity: item.intensity,
					cadence: item.cadence != null && item.cadence > 0 ? item.cadence : null,
					metres: item.volume.value,
					rest: false
				});
				continue;
			}
			if (!item.volume) continue; // A step without duration occupies no time on the profile.
			if (!positive(item.volume.value)) return 'Step durations must be greater than zero.';
			out.push({
				phase,
				seconds: Math.max(1, Math.round(item.volume.value)),
				intensity: item.intensity ?? null,
				cadence: item.cadence != null && item.cadence > 0 ? item.cadence : null,
				metres: null,
				rest: item.effort === 'rest'
			});
		}
	}
	return null;
}

/** Resolve the display axis from the prescribed targets and the athlete's known thresholds. */
function resolveAxis(
	unit: 'watts' | 'pace',
	targets: readonly ProfileTarget[],
	ftp: number | null
): ProfileAxis {
	/** True when at least one step has this kind of goal. */
	const has = (kind: keyof ProfileTarget) => targets.some((target) => target[kind] !== null);
	if (unit === 'pace') return has('pace') ? 'pace' : has('percent') ? 'percent' : 'hr';
	if (has('percent') || has('watts'))
		// Without an FTP a relative prescription stays % of threshold; absolute watts ride alone.
		return positive(ftp) || (has('watts') && !has('percent')) ? 'watts' : 'percent';
	return has('hr') ? 'hr' : 'percent';
}

/** Project one prescribed target onto the display axis; unprescribable targets stay gaps. */
function axisValue(target: ProfileTarget, axis: ProfileAxis, ftp: number | null): number | null {
	switch (axis) {
		case 'watts':
			return (
				target.watts ??
				(target.percent !== null && positive(ftp) ? (target.percent * (ftp as number)) / 100 : null)
			);
		case 'percent':
			return target.percent;
		case 'pace':
			return target.pace;
		case 'hr':
			return target.hr;
	}
}

/** Zone bands in axis units; bands without the threshold they need stay empty, never guessed. */
function zoneBands(axis: ProfileAxis, unit: 'watts' | 'pace', ftp: number | null): ProfileBand[] {
	if (axis === 'percent') {
		const edges = [0, ...zoneFloors(unit)];
		return edges.map((from, index) => ({
			zone: (index + 1) as Zone,
			from,
			to: index + 1 < edges.length ? edges[index + 1]! : null
		}));
	}
	if (axis !== 'watts' || !positive(ftp)) return [];
	const scale = (ftp as number) / 100;
	const edges = [0, ...zoneFloors(unit)];
	return edges.map((from, index) => ({
		zone: (index + 1) as Zone,
		from: from * scale,
		to: index + 1 < edges.length ? edges[index + 1]! * scale : null
	}));
}

/** A prescribed source step before its axis values are resolved. */
type DraftSegment = Omit<ProfileSegment, 'fromValue' | 'toValue'>;

/** Sample the expanded steps to one profile. The caller guarantees at least one timed step. */
function sampleSteps(
	flat: readonly FlatStep[],
	unit: 'watts' | 'pace',
	thresholds: ProfileThresholds,
	zoned: boolean
): WorkoutProfile {
	const axisTargets: ProfileTarget[] = [];
	const samples: ProfileSample[] = [];
	const segments: DraftSegment[] = [];
	let t = 0;
	for (const step of flat) {
		const resolved = step.intensity ? resolveIntensity(step.intensity, unit) : null;
		let first: ProfileTarget = emptyTarget;
		let last: ProfileTarget = emptyTarget;
		for (let second = 0; second < step.seconds; second++) {
			const target = targetAt(resolved, second, step.seconds, step.cadence);
			if (second === 0) first = target;
			if (second === step.seconds - 1) last = target;
			axisTargets.push(target);
			samples.push({ t: t + second, target, value: null, zone: null });
		}
		segments.push({
			start: t,
			end: t + step.seconds,
			phase: step.phase,
			cadence: step.cadence,
			from: first,
			to: last,
			zone: zoned
				? maxZone(
						zoneOfTarget(first, unit, thresholds.ftp),
						zoneOfTarget(last, unit, thresholds.ftp)
					)
				: null,
			metres: step.metres ?? null,
			rest: step.rest === true
		});
		t += step.seconds;
	}
	const axis = resolveAxis(unit, axisTargets, thresholds.ftp);
	/** The training zone a goal falls in. */
	const zone = (target: ProfileTarget) =>
		zoned ? zoneOfTarget(target, unit, thresholds.ftp) : null;
	return {
		axis,
		seconds: t,
		samples: samples.map((sample) => ({
			...sample,
			value: axisValue(sample.target, axis, thresholds.ftp),
			zone: zone(sample.target)
		})),
		segments: segments.map((segment) => ({
			...segment,
			fromValue: axisValue(segment.from, axis, thresholds.ftp),
			toValue: axisValue(segment.to, axis, thresholds.ftp)
		})),
		bands: zoned ? zoneBands(axis, unit, thresholds.ftp) : []
	};
}

/**
 * Sample a canonical SWF workout to a 1 s target series per sport. Repeats expand, sections
 * keep their phase, ramps interpolate per second and every sample carries its zone. A workout
 * without timed steps, distance volumes or a broken structure fails instead of approximating.
 */
export function sampleSwfProfile(
	workout: SwfWorkout,
	thresholds: ProfileThresholds = { ftp: null }
): Result<WorkoutProfile> {
	if (!Object.hasOwn(WATTS_SPORTS, workout.sport))
		return err(`Unsupported sport: ${workout.sport}`);
	const flat: FlatStep[] = [];
	const error = flattenItems(workout.content, 'main', 1, flat, {
		sport: workout.sport,
		paceSeconds: thresholds.paceSeconds
	});
	if (error) return err(error);
	if (!flat.length) return err('Workout has no timed steps.');
	return ok(
		sampleSteps(
			flat,
			WATTS_SPORTS[workout.sport] ? 'watts' : 'pace',
			thresholds,
			workout.sport !== 'swimming' && workout.sport !== 'rowing'
		)
	);
}

/** One stored step re-expressed as an SWF intensity; targets keep their own measurement unit. */
function nativeIntensity(step: WorkoutStep, unit: 'watts' | 'pace'): Result<SwfIntensity> {
	const of = unit === 'watts' ? 'ftp' : 'threshold';
	if (step.target === undefined && step.percent !== undefined) {
		if (!positive(step.percent)) return err('Relative targets must be a positive % of threshold.');
		return ok({
			type: 'constant',
			quantity: unit === 'watts' ? 'power' : 'speed',
			value: { percent: step.percent, of }
		});
	}
	const target = step.target as StepTarget | undefined;
	if (target === undefined || step.percent !== undefined)
		return err('Choose one target for this step.');
	if (target.kind === 'power') {
		if (!Number.isSafeInteger(target.watts) || target.watts <= 0)
			return err('Enter positive whole watts.');
		return ok({ type: 'constant', quantity: 'power', value: target.watts });
	}
	if (target.kind === 'pace') {
		// Stored paces are seconds per km, fastest first; SWF speed is m/s. The midpoint is
		// taken in the stored pace unit, matching how percent and heart-rate ranges prescribe.
		if (!positive(target.min) || !positive(target.max) || target.min > target.max)
			return err('Enter positive paces as m:ss, fastest first.');
		return ok({
			type: 'constant',
			quantity: 'speed',
			value: 1000 / ((target.min + target.max) / 2)
		});
	}
	if (target.kind === 'hr') {
		if (
			!Number.isSafeInteger(target.min) ||
			!Number.isSafeInteger(target.max) ||
			target.min <= 0 ||
			target.min > target.max
		)
			return err('Enter positive whole heart rates, lowest first.');
		return ok({ type: 'range', quantity: 'heart_rate', min: target.min, max: target.max });
	}
	return err(`Unsupported target: ${(target as { kind: string }).kind}.`);
}

/**
 * Sample a stored native workout. The steps convert losslessly to the SWF shape first, so both
 * sources share one sampler; invalid steps fail the whole profile instead of being smoothed.
 */
export function sampleWorkoutProfile(
	workout: Workout,
	sport: SportDescriptor,
	thresholds: ProfileThresholds = { ftp: null }
): Result<WorkoutProfile> {
	const unit = sport.unit;
	const items: SwfItem[] = [];
	for (const [index, step] of workout.steps.entries()) {
		if (isDistanceStep(step)) {
			if (sport.id !== 'swim') return err('Distance steps are only available for swimming.');
			const seconds = distanceStepSeconds(step, thresholds.paceSeconds);
			if (seconds === null)
				return err(`Workout ${workout.id} step ${index + 1} needs a CSS threshold.`);
			const intensity = nativeIntensity({ minutes: seconds / 60, percent: step.percent }, unit);
			if (!intensity.ok) return err(`Workout ${workout.id} step ${index + 1}: ${intensity.error}`);
			items.push({
				type: 'step',
				volume: { type: 'constant', quantity: 'distance', value: step.metres },
				intensity: intensity.value
			});
			if (step.restSeconds)
				items.push({
					type: 'step',
					effort: 'rest',
					volume: { type: 'constant', quantity: 'duration', value: step.restSeconds }
				});
			continue;
		}
		if (!Number.isFinite(step.minutes) || step.minutes <= 0)
			return err(`Workout ${workout.id} step ${index + 1} has an invalid duration in minutes.`);
		const intensity = nativeIntensity(step, unit);
		if (!intensity.ok) return err(`Workout ${workout.id} step ${index + 1}: ${intensity.error}`);
		items.push({
			type: 'step',
			volume: {
				type: 'constant',
				quantity: 'duration',
				value: Math.max(1, Math.round(step.minutes * 60))
			},
			intensity: intensity.value,
			...(step.cadence != null && step.cadence > 0 ? { cadence: step.cadence } : {})
		});
	}
	return sampleSwfProfile(
		{
			title: workout.name,
			sport: FORMAT_SPORT[sport.id] ?? (unit === 'watts' ? 'cycling' : 'running'),
			content: items
		},
		thresholds
	);
}
