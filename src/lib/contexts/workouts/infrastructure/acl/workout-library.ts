// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks the library files before the app uses them.
 */

import { parseSwf } from '$lib/formats/swf';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import {
	coachIntensity,
	LIBRARY_CATEGORIES,
	type CatalogEntry,
	type Difficulty,
	type Emphasis,
	type Workout,
	type WorkoutShape
} from '../../domain/model';
import { swfToWorkout } from './swf';

/** The known levels. */
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'moderate', 'hard'];
/** The known kinds of effort. */
const EMPHASES: readonly Emphasis[] = [
	'recovery',
	'endurance',
	'tempo',
	'sweetspot',
	'threshold',
	'vo2',
	'anaerobic',
	'test'
];
/** The known shapes. */
const SHAPES: readonly WorkoutShape[] = [
	'steady',
	'long',
	'mid',
	'short',
	'burst',
	'wave',
	'ladder',
	'mixed',
	'test'
];

/** Whether a value is a set of named fields. */
const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether a value is a real number above zero. */
const positive = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value > 0;
/** Unknown or malformed optional measurements become null, never zero. */
const measured = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
/** The value when it is in the list, or null. */
const member = <T extends string>(values: readonly T[], value: unknown): T | null =>
	values.includes(value as T) ? (value as T) : null;

/** The SWF sports the library format knows, as the app's sport IDs. */
const SWF_SPORTS: Readonly<Record<string, SportId>> = {
	cycling: 'ride',
	running: 'run',
	swimming: 'swim',
	rowing: 'row'
};

/**
 * Validate one generated row; identity, sport, category and duration are required. The
 * sport must be registered and score load, and the row must use that sport's own load
 * method, so a sport added to the registry is accepted with no change here.
 * The naming fields are optional: an index without them still decodes (5.2).
 */
function decodeEntry(row: unknown, registry: SportRegistry): CatalogEntry | null {
	if (!isObject(row)) return null;
	const { id, sport, title, category, durationMin, loadMethod, zones, tags } = row;
	if (typeof id !== 'string' || !id.startsWith('library:')) return null;
	if (typeof sport !== 'string' || typeof title !== 'string' || !title.trim()) return null;
	const descriptor = getSport(sport, registry);
	if (!descriptor.ok || descriptor.value.id !== sport) return null;
	const libraryCategory = member(LIBRARY_CATEGORIES, category);
	const distance =
		isObject(row.distance) &&
		positive(row.distance.timeNumerator) &&
		positive(row.distance.loadNumerator) &&
		measured(row.distance.restSeconds) !== null
			? {
					timeNumerator: row.distance.timeNumerator,
					loadNumerator: row.distance.loadNumerator,
					restSeconds: row.distance.restSeconds as number
				}
			: null;
	if (
		!libraryCategory ||
		(durationMin === null ? !distance : !positive(durationMin)) ||
		(row.distance !== undefined && row.distance !== null && !distance)
	)
		return null;
	if (row.planningMinutes !== undefined && !positive(row.planningMinutes)) return null;
	const method = descriptor.value.load;
	if (method === 'none' || loadMethod !== method) return null;
	// Naming fields: unknown or malformed values become null, never reject the index (5.2).
	const name = typeof row.name === 'string' && row.name.trim() ? row.name : title;
	const shape = member(SHAPES, row.shape);
	const effortSeconds = measured(row.effortSeconds);
	const efforts = measured(row.efforts);
	const outline = typeof row.outline === 'string' && row.outline.trim() ? row.outline : null;
	const copyOf = typeof row.copyOf === 'string' && row.copyOf.trim() ? row.copyOf : null;
	return {
		id,
		sport,
		title,
		name,
		shape,
		effortSeconds,
		efforts,
		outline,
		copyOf,
		category: libraryCategory,
		durationMin: durationMin as number | null,
		distance,
		...(row.planningMinutes !== undefined && { planningMinutes: row.planningMinutes as number }),
		tssAtFtp: measured(row.tssAtFtp),
		if: measured(row.if),
		difficulty: member(DIFFICULTIES, row.difficulty),
		emphasis: member(EMPHASES, row.emphasis),
		loadMethod: method,
		zones:
			Array.isArray(zones) && zones.length === 7 && zones.every((z) => measured(z) !== null)
				? zones
				: [],
		tags: Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : []
	};
}

/** Decode the generated index. A malformed row or duplicate ID rejects the whole index. */
export function decodeIndex(
	json: unknown,
	registry: SportRegistry = SPORTS
): Result<readonly CatalogEntry[]> {
	if (!Array.isArray(json)) return err('Workout library index is not a list.');
	const entries: CatalogEntry[] = [];
	const seen = new Set<string>();
	for (const [index, row] of json.entries()) {
		const entry = decodeEntry(row, registry);
		if (!entry || seen.has(entry.id))
			return err(`Workout library index row ${index + 1} is invalid.`);
		seen.add(entry.id);
		entries.push(entry);
	}
	return ok(entries);
}

/** Build an executable workout from a library chunk document, keyed by its stable index ID. */
export function decodeLibraryWorkout(entry: CatalogEntry, document: unknown): Result<Workout> {
	const parsed = parseSwf(document);
	if (!parsed.ok) return err(`Library workout ${entry.id} is invalid: ${parsed.error}`);
	const sport = Object.hasOwn(SWF_SPORTS, parsed.value.sport)
		? SWF_SPORTS[parsed.value.sport]
		: null;
	if (sport !== entry.sport)
		return err(`Library workout ${entry.id} does not match its index sport.`);
	const workout = swfToWorkout(parsed.value);
	if (!workout.ok) return err(`Library workout ${entry.id} cannot be ridden: ${workout.error}`);
	return ok({
		...workout.value,
		id: entry.id,
		trainingIntensity: coachIntensity(entry.difficulty)
	});
}
