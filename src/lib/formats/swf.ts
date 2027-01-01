// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app's own form of a workout: a list of steps, each with a duration and a target, which can be
 * repeated. Everything from another program is turned into this form first.
 */

import * as z from 'zod/mini';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/**
 * Pinned subset of the Structured Workout Format (SweatStack, MIT) version 0.4.0:
 * https://github.com/SweatStack/structured-workout-format (commit 8aa40ae).
 * Only constant durations/distances, integer repeats and power/speed/HR/RPE targets
 * are accepted; parameter references, ranges of volume and swimming are rejected.
 */
export const SWF_VERSION = '0.4.0';
/** Nesting depth, repeat count and expanded step count an SWF workout may reach. */
export const SWF_LIMITS = Object.freeze({ depth: 4, repeat: 100, expandedSteps: 2000 });

/** The sports an SWF workout can be for. */
export type SwfSport = 'cycling' | 'running' | 'swimming' | 'rowing';
/** What a percentage target is a percent of: FTP or the sport's threshold. */
export type SwfReference = 'ftp' | 'threshold';
/** A target value: absolute, or a percent of FTP or threshold. */
export type SwfValue = number | Readonly<{ percent: number; of: SwfReference }>;
/** What a step targets: power, speed, heart rate or RPE (CR10 scale). */
export type SwfQuantity = 'power' | 'speed' | 'heart_rate' | 'rpe_cr10';
/** A step target: one value, a range to stay in, or a ramp from start to end. */
export type SwfIntensity =
	| Readonly<{ type: 'constant'; quantity: SwfQuantity; value: SwfValue }>
	| Readonly<{ type: 'range'; quantity: SwfQuantity; min: SwfValue; max: SwfValue }>
	| Readonly<{ type: 'ramp'; quantity: SwfQuantity; start: SwfValue; end: SwfValue }>;
/** How long a step lasts: a fixed duration (s) or distance (m). */
export type SwfVolume = Readonly<{
	/** A fixed length; the only kind this app accepts. */
	type: 'constant';
	/** Whether the value is time or distance. */
	quantity: 'duration' | 'distance';
	/** Seconds or metres. */
	value: number;
}>;
/** One step of a workout, with its target and how long it lasts. */
export type SwfStep = Readonly<{
	/** Marks this item as a step. */
	type: 'step';
	/** Whether it is an effort or a rest. */
	effort?: 'work' | 'rest';
	/** A remark by the workout's author. */
	note?: string;
	/** The wanted turns of the pedals, or steps, per minute. */
	cadence?: number;
	/** How long it lasts. Without it the step has no fixed end. */
	volume?: SwfVolume;
	/** How hard it should be. */
	intensity?: SwfIntensity;
}>;
/** A block of items repeated `count` times. */
export type SwfRepeat = Readonly<{
	/** Marks this item as a repeated block. */
	type: 'repeat';
	/** A remark by the workout's author. */
	note?: string;
	/** How many times. */
	count: number;
	/** What is repeated. */
	content: readonly SwfItem[];
}>;
/** A warm-up, main set or cool-down grouping of items. */
export type SwfSection = Readonly<{
	/** Marks this item as a section. */
	type: 'section';
	/** A remark by the workout's author. */
	note?: string;
	/** Which part of the workout it is. */
	phase: 'warmup' | 'main' | 'cooldown';
	/** What is in it. */
	content: readonly SwfItem[];
}>;
/** Anything a workout or block contains. */
export type SwfItem = SwfStep | SwfRepeat | SwfSection;
/** One structured workout in the pinned SWF subset. */
export type SwfWorkout = Readonly<{
	/** The version of the format; a file with another version is refused. */
	version?: typeof SWF_VERSION;
	/** The workout's name. */
	title: string;
	/** The author's explanation. */
	description?: string;
	sport: SwfSport;
	/** The steps and blocks, in order. */
	content: readonly SwfItem[];
}>;

/** A number above zero. */
const positive = z.number().check(z.positive());
/** A text that is neither empty nor endless. */
const text = z.string().check(z.minLength(1), z.maxLength(2000));
/** The check of a target value. */
const value = z.union([
	positive,
	z.strictObject({ percent: positive, of: z.enum(['ftp', 'threshold']) })
]);
/** The check of what a target measures. */
const quantity = z.enum(['power', 'speed', 'heart_rate', 'rpe_cr10']);
/** The check of a step's target. */
const intensity = z.discriminatedUnion('type', [
	z.strictObject({ type: z.literal('constant'), quantity, value }),
	z.strictObject({ type: z.literal('range'), quantity, min: value, max: value }),
	z.strictObject({ type: z.literal('ramp'), quantity, start: value, end: value })
]);
/** The check of a step's length. */
const volume = z.strictObject({
	type: z.literal('constant'),
	quantity: z.enum(['duration', 'distance']),
	value: positive
});
/** The check of one step. */
const step = z.strictObject({
	type: z.literal('step'),
	effort: z.optional(z.enum(['work', 'rest'])),
	note: z.optional(text),
	cadence: z.optional(z.number().check(z.minimum(0), z.maximum(255))),
	volume: z.optional(volume),
	intensity: z.optional(intensity)
});
/** The check of a step, repeat or section. The last two contain items themselves. */
const item: z.ZodMiniType<SwfItem> = z.discriminatedUnion('type', [
	step,
	z.strictObject({
		type: z.literal('repeat'),
		note: z.optional(text),
		count: z.int().check(z.minimum(1), z.maximum(SWF_LIMITS.repeat)),
		get content() {
			return z.array(item).check(z.minLength(1));
		}
	}),
	z.strictObject({
		type: z.literal('section'),
		note: z.optional(text),
		phase: z.enum(['warmup', 'main', 'cooldown']),
		get content() {
			return z.array(item).check(z.minLength(1));
		}
	})
]);
/** The strict schema an SWF file must pass; unknown fields are refused. */
export const swfWorkout: z.ZodMiniType<SwfWorkout> = z.strictObject({
	$schema: z.optional(z.string()),
	version: z.optional(z.literal(SWF_VERSION)),
	title: text,
	description: z.optional(text),
	sport: z.enum(['cycling', 'running', 'swimming', 'rowing']),
	content: z.array(item).check(z.minLength(1))
});

/** One executable step after sections and repeats are expanded. Unknown parts stay null. */
export type FlatSwfStep = Readonly<{
	/** The part of the workout the step belongs to. */
	phase: 'warmup' | 'main' | 'cooldown';
	effort: 'work' | 'rest';
	/** How long, when the step is measured in time. */
	seconds: number | null;
	/** How far, when the step is measured in distance. */
	metres: number | null;
	/** How hard. */
	intensity: SwfIntensity | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
}>;

/** Reject a step that has nothing to prescribe, matching SWF's step constraint. */
function emptyStep(step: SwfStep) {
	return !step.volume && !step.intensity && step.effort !== 'rest';
}

/** Validate untrusted JSON against the pinned subset, including depth and expansion limits. */
export function parseSwf(input: unknown): Result<SwfWorkout> {
	const parsed = swfWorkout.safeParse(input);
	if (!parsed.success) return err(`Invalid SWF workout: ${parsed.error.issues[0]?.message}`);
	const flat = flattenSwf(parsed.data);
	return flat.ok ? ok(parsed.data) : flat;
}

/**
 * Expand sections and repeats into an ordered step list. Rejects empty steps, nesting
 * deeper than the limit and expansions beyond the step cap before allocating them.
 */
export function flattenSwf(workout: SwfWorkout): Result<FlatSwfStep[]> {
	const steps: FlatSwfStep[] = [];
	/** Goes through the steps, also those inside repeats; gives an error in words, or null. */
	const visit = (
		items: readonly SwfItem[],
		phase: FlatSwfStep['phase'],
		depth: number
	): string | null => {
		if (depth > SWF_LIMITS.depth) return 'SWF nesting is too deep.';
		for (const entry of items) {
			if (entry.type === 'step') {
				if (emptyStep(entry)) return 'SWF step needs a volume, an intensity or a rest effort.';
				if (steps.length >= SWF_LIMITS.expandedSteps) return 'SWF workout has too many steps.';
				steps.push({
					phase,
					effort: entry.effort ?? 'work',
					seconds: entry.volume?.quantity === 'duration' ? entry.volume.value : null,
					metres: entry.volume?.quantity === 'distance' ? entry.volume.value : null,
					intensity: entry.intensity ?? null,
					cadence: entry.cadence != null && entry.cadence > 0 ? entry.cadence : null
				});
			} else if (entry.type === 'section') {
				const failed = visit(entry.content, entry.phase, depth + 1);
				if (failed) return failed;
			} else {
				for (let i = 0; i < entry.count; i++) {
					const failed = visit(entry.content, phase, depth + 1);
					if (failed) return failed;
				}
			}
		}
		return null;
	};
	const failed = visit(workout.content, 'main', 0);
	return failed ? err(failed) : ok(steps);
}

/** Read a relative target as a percentage of the matching threshold; absolute values are null. */
export const percentOf = (value: SwfValue): number | null =>
	typeof value === 'number' ? null : value.percent;
