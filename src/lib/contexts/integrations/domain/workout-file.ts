// SPDX-License-Identifier: Apache-2.0
/**
 * @file Workout files attached to planned Intervals.icu events: pure encoders from a workout's
 * steps to a Zwift .zwo (percent-of-threshold steps) or an .erg text file (absolute-watt steps).
 * No I/O and no FTP lookup — percents stay percents and watts stay watts.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';

/**
 * One step of a workout as it crosses into the integrations context, written as a union of complete
 * steps — structurally the same as `{minutes; cadence?}` intersected with the target union, but
 * each kind narrows on `kind`. It mirrors the workouts context's steps structurally; the ACL
 * adapter maps between them, and this domain never imports workouts internals.
 */
export type ExportStep =
	| Readonly<{ minutes: number; cadence?: number; kind: 'percent'; percent: number }>
	| Readonly<{ minutes: number; cadence?: number; kind: 'power'; watts: number }>
	| Readonly<{
			minutes: number;
			cadence?: number;
			kind: 'pace';
			min: number;
			max: number;
	  }>
	| Readonly<{
			minutes: number;
			cadence?: number;
			kind: 'hr';
			min: number;
			max: number;
	  }>
	| Readonly<{
			metres: number;
			restSeconds?: number;
			minutes?: never;
			cadence?: never;
			kind: 'percent';
			percent: number;
	  }>;

/** A workout projected for export: everything the encoders need, nothing from workouts internals. */
export type WorkoutExportDto = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The name on screen; escaped into the file, and never fabricated when missing. */
	name: string;
	/** The sport it is for; only 'ride' has a file encoder in v1. */
	sport: SportId;
	/** The steps, in order. */
	steps: readonly ExportStep[];
}>;

/** A percent step, the input of the .zwo encoder. */
type PercentStep = Extract<ExportStep, { minutes: number; kind: 'percent' }>;
/** An absolute-watt step, the input of the .erg encoder. */
type PowerStep = Extract<ExportStep, { kind: 'power' }>;

/**
 * Encode one workout into the file attached to its Intervals.icu event. A ride workout whose steps
 * are all percentages becomes a .zwo Zwift file; all absolute watts becomes an .erg text file.
 * Everything else — another sport, a missing name, pace or heart-rate targets, mixed kinds, no
 * steps, values the format cannot represent — is a normal outcome `{skip: reason}`, so the
 * event can still be pushed without a file. No FTP lookup happens here: percents stay percents
 * and watts stay watts.
 */
export function encodeWorkoutFile(
	workout: WorkoutExportDto
): { filename: string; contents: string } | { skip: string } {
	if (workout.sport !== 'ride')
		return { skip: `Sport "${workout.sport}" has no workout-file encoder in v1.` };
	if (!workout.name.trim() || /[\r\n]/.test(workout.name))
		return {
			skip: 'The workout has no usable single-line name, and a name is never fabricated.'
		};
	if (!workout.steps.length)
		return { skip: 'The workout has no steps, so there is nothing to encode.' };
	const kinds = new Set(workout.steps.map((step) => step.kind));
	if (kinds.has('pace') || kinds.has('hr'))
		return { skip: 'Pace and heart-rate step targets have no workout-file encoder in v1.' };
	if (kinds.size !== 1)
		return {
			skip: 'Steps mixing percent and absolute watts have no workout-file encoder in v1.'
		};
	const zwo = kinds.has('percent');
	const encoded = zwo ? encodeZwo(workout) : encodeErg(workout);
	// An unencodable step is a skip carrying the encoder's reason, never an exception or a fake file.
	if (!encoded.ok) return { skip: encoded.error };
	return {
		filename: `${fileBase(workout.name)}.${zwo ? 'zwo' : 'erg'}`,
		contents: encoded.value
	};
}

/**
 * The Zwift .zwo dialect written here: a `<workout_file>` root with the escaped name,
 * `<sportType>bike</sportType>` and one `<workout>` holding a `<SteadyState>` per step, with
 * `Duration` in whole seconds and `Power` as a fraction of threshold rounded to four decimals.
 * This is the shape the repo's own `zwoToSwf` reads, so an encoded file round-trips through
 * it; the plan's sketch of a `<workbook><intervals_t><interval>` element
 * shape is rejected by that reader and is not written here. Cadence is deliberately omitted:
 * v1 exports duration and power only, and per-interval cadence support differs between ZWO
 * readers (the .erg encoder drops it as well).
 */
function encodeZwo(workout: WorkoutExportDto): Result<string> {
	const intervals: string[] = [];
	for (const [index, step] of workout.steps.filter(isPercentStep).entries()) {
		const seconds = Math.round(step.minutes * 60);
		const fraction = Math.round((step.percent / 100) * 10_000) / 10_000;
		if (
			!Number.isSafeInteger(seconds) ||
			seconds <= 0 ||
			!Number.isFinite(fraction) ||
			fraction <= 0
		)
			return err(
				`Step ${index + 1} cannot be written to a .zwo file: its duration or percent is not representable.`
			);
		// No cadence attribute in the v1 output, on purpose (see the dialect note above).
		intervals.push(`\t\t<SteadyState Duration="${seconds}" Power="${fraction}"/>`);
	}
	return ok(
		[
			'<workout_file>',
			`\t<name>${escapeXml(workout.name)}</name>`,
			'\t<sportType>bike</sportType>',
			'\t<workout>',
			...intervals,
			'\t</workout>',
			'</workout_file>'
		].join('\n') + '\n'
	);
}

/**
 * The .erg text form written here, as TrainerRoad and the other readers of these files document
 * it: a `[COURSE HEADER]` section with the version, the units, the name and the column heading
 * `MINUTES WATTS`, then a `[COURSE DATA]` section with two rows per step: its start and its end
 * in minutes, both with the watts of the step. Both sections are closed. Without the end row the
 * last step would have no length. Cadence is dropped, like in the .zwo encoder.
 */
function encodeErg(workout: WorkoutExportDto): Result<string> {
	const rows: string[] = [];
	let start = 0;
	for (const [index, step] of workout.steps.filter(isPowerStep).entries()) {
		if (
			!Number.isFinite(step.minutes) ||
			step.minutes <= 0 ||
			!Number.isFinite(step.watts) ||
			step.watts < 0
		)
			return err(
				`Step ${index + 1} cannot be written to an .erg file: its duration or watts is not representable.`
			);
		const end = start + step.minutes;
		rows.push(`${start.toFixed(2)}\t${step.watts}`, `${end.toFixed(2)}\t${step.watts}`);
		start = end;
	}
	return ok(
		[
			'[COURSE HEADER]',
			'VERSION = 2',
			'UNITS = ENGLISH',
			`DESCRIPTION = ${workout.name}`,
			`FILE NAME = ${fileBase(workout.name)}`,
			'MINUTES WATTS',
			'[END COURSE HEADER]',
			'[COURSE DATA]',
			...rows,
			'[END COURSE DATA]'
		].join('\n') + '\n'
	);
}

/** Narrows a step to the percent kind, so the .zwo encoder can read `percent` directly. */
function isPercentStep(step: ExportStep): step is PercentStep {
	return step.kind === 'percent' && 'minutes' in step;
}

/** Narrows a step to the absolute-watt kind, so the .erg encoder can read `watts` directly. */
function isPowerStep(step: ExportStep): step is PowerStep {
	return step.kind === 'power';
}

/** Escapes the XML markup characters in element text: `&` first, then `<` and `>`. */
function escapeXml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * The file-name base: the workout name with characters that are invalid or confusing in file
 * names replaced by underscores. The name is already known to be a non-empty single line, so
 * the result never is empty either. Control characters are checked by code, not by a regex
 * literal, so the source stays free of control-character patterns.
 */
function fileBase(name: string): string {
	const invalid = /[\\/:*?"<>|]/;
	return [...name]
		.map((char) => (invalid.test(char) || char.charCodeAt(0) < 0x20 ? '_' : char))
		.join('')
		.trim();
}
