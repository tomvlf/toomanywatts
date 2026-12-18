// SPDX-License-Identifier: Apache-2.0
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
export type SwfSport = 'cycling' | 'running';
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
	type: 'constant';
	quantity: 'duration' | 'distance';
	value: number;
}>;
/** One step of a workout, with its target and how long it lasts. */
export type SwfStep = Readonly<{
	type: 'step';
	effort?: 'work' | 'rest';
	note?: string;
	cadence?: number;
	volume?: SwfVolume;
	intensity?: SwfIntensity;
}>;
/** A block of items repeated `count` times. */
export type SwfRepeat = Readonly<{
	type: 'repeat';
	note?: string;
	count: number;
	content: readonly SwfItem[];
}>;
/** A warm-up, main set or cool-down grouping of items. */
export type SwfSection = Readonly<{
	type: 'section';
	note?: string;
	phase: 'warmup' | 'main' | 'cooldown';
	content: readonly SwfItem[];
}>;
/** Anything a workout or block contains. */
export type SwfItem = SwfStep | SwfRepeat | SwfSection;
/** One structured workout in the pinned SWF subset. */
export type SwfWorkout = Readonly<{
	version?: typeof SWF_VERSION;
	title: string;
	description?: string;
	sport: SwfSport;
	content: readonly SwfItem[];
}>;

const positive = z.number().check(z.positive());
const text = z.string().check(z.minLength(1), z.maxLength(2000));
const value = z.union([
	positive,
	z.strictObject({ percent: positive, of: z.enum(['ftp', 'threshold']) })
]);
const quantity = z.enum(['power', 'speed', 'heart_rate', 'rpe_cr10']);
const intensity = z.discriminatedUnion('type', [
	z.strictObject({ type: z.literal('constant'), quantity, value }),
	z.strictObject({ type: z.literal('range'), quantity, min: value, max: value }),
	z.strictObject({ type: z.literal('ramp'), quantity, start: value, end: value })
]);
const volume = z.strictObject({
	type: z.literal('constant'),
	quantity: z.enum(['duration', 'distance']),
	value: positive
});
const step = z.strictObject({
	type: z.literal('step'),
	effort: z.optional(z.enum(['work', 'rest'])),
	note: z.optional(text),
	cadence: z.optional(z.number().check(z.minimum(0), z.maximum(255))),
	volume: z.optional(volume),
	intensity: z.optional(intensity)
});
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
	sport: z.enum(['cycling', 'running']),
	content: z.array(item).check(z.minLength(1))
});

/** One executable step after sections and repeats are expanded. Unknown parts stay null. */
export type FlatSwfStep = Readonly<{
	phase: 'warmup' | 'main' | 'cooldown';
	effort: 'work' | 'rest';
	seconds: number | null;
	metres: number | null;
	intensity: SwfIntensity | null;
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
