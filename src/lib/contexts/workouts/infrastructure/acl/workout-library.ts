// SPDX-License-Identifier: Apache-2.0
import { parseSwf } from '$lib/formats/swf';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	coachIntensity,
	LIBRARY_CATEGORIES,
	type CatalogEntry,
	type Difficulty,
	type Emphasis,
	type Workout
} from '../../domain/model';
import { swfToWorkout } from './swf';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'moderate', 'hard'];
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

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const positive = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value > 0;
/** Unknown or malformed optional measurements become null, never zero. */
const measured = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const member = <T extends string>(values: readonly T[], value: unknown): T | null =>
	values.includes(value as T) ? (value as T) : null;

/** Validate one generated row; identity, sport, category and duration are required. */
function decodeEntry(row: unknown): CatalogEntry | null {
	if (!isObject(row)) return null;
	const { id, sport, title, category, durationMin, loadMethod, zones, tags } = row;
	if (typeof id !== 'string' || !id.startsWith('library:')) return null;
	if ((sport !== 'ride' && sport !== 'run') || typeof title !== 'string' || !title.trim())
		return null;
	const libraryCategory = member(LIBRARY_CATEGORIES, category);
	if (!libraryCategory || !positive(durationMin)) return null;
	const method = sport === 'ride' ? ('powerTSS' as const) : ('rTSS' as const);
	if (loadMethod !== method) return null;
	return {
		id,
		sport,
		title,
		category: libraryCategory,
		durationMin,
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
export function decodeIndex(json: unknown): Result<readonly CatalogEntry[]> {
	if (!Array.isArray(json)) return err('Workout library index is not a list.');
	const entries: CatalogEntry[] = [];
	const seen = new Set<string>();
	for (const [index, row] of json.entries()) {
		const entry = decodeEntry(row);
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
	if ((parsed.value.sport === 'cycling' ? 'ride' : 'run') !== entry.sport)
		return err(`Library workout ${entry.id} does not match its index sport.`);
	const workout = swfToWorkout(parsed.value);
	if (!workout.ok) return err(`Library workout ${entry.id} cannot be ridden: ${workout.error}`);
	return ok({
		...workout.value,
		id: entry.id,
		trainingIntensity: coachIntensity(entry.difficulty)
	});
}
