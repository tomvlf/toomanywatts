// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { resampleByDistance } from './climbGroups';
import type { NamedClimbCatalogEntry } from './namedCatalog';
import type { StoredClimb } from './rows';

/**
 * A climb the athlete named on this device ("Name this climb", plan step 6.1), for local
 * hills no catalog knows. It names one detected climb group, and its path is the
 * ascent the athlete named it from, so the named-climb job can match it on every ride
 * like a catalog climb. Stored and backed up; never sent anywhere.
 */
export type AthleteNamedClimb = Readonly<{
	/** `athlete:${groupId}`: one name per climb group. */
	id: ID;
	name: string;
	/** The climb group named; a later group merge may retire it, the path still matches. */
	groupId: ID;
	/** The detected ascent whose path became the checkpoints. */
	sourceClimbId: ID;
	/** Dense path from foot (first) to top (last). */
	checkpoints: readonly LatLng[];
	/** Ridden length of the source ascent, in metres. */
	lengthM: number;
	/** When the athlete named or last renamed it, in Unix ms. */
	namedAt: number;
}>;

/** Long enough for "Kapelmuur via de Oudenbergstraat", short enough for a table cell. */
export const ATHLETE_CLIMB_NAME_MAX = 60;
/**
 * Checkpoint spacing of an athlete-named path. Dense, so the matcher's 10% miss share
 * absorbs GPS drift on single checkpoints while a ride on another road still misses
 * many in a row.
 */
export const ATHLETE_CHECKPOINT_SPACING_M = 25;

/** The named-climb ID of a climb the athlete named, from its group: `athlete:<groupId>`. */
export const athleteClimbId = (groupId: ID): ID => `athlete:${groupId}`;
/** Whether a named-climb ID is one the athlete gave, not a catalog entry. */
export const isAthleteClimbId = (id: ID): boolean => id.startsWith('athlete:');

/** The group a stored climb belongs to; rows from before grouping stand alone. */
export const climbGroupId = (climb: StoredClimb): ID => climb.groupId ?? climb.id;

/** Trim and collapse whitespace; refuse an empty, too long or control-character name. */
export function cleanClimbName(name: string): Result<string> {
	const cleaned = name.replace(/\s+/g, ' ').trim();
	if (!cleaned) return err('Enter a name for the climb.');
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(cleaned)) return err('The name contains control characters.');
	if ([...cleaned].length > ATHLETE_CLIMB_NAME_MAX)
		return err(`Use at most ${ATHLETE_CLIMB_NAME_MAX} characters.`);
	return ok(cleaned);
}

/**
 * Name a detected climb's group. Renaming keeps the original path, so the matched
 * history does not shift when only the name changes.
 */
export function nameClimb(
	climb: StoredClimb,
	name: string,
	now: number,
	existing: AthleteNamedClimb | null = null
): Result<AthleteNamedClimb> {
	const cleaned = cleanClimbName(name);
	if (!cleaned.ok) return cleaned;
	if (existing) return ok({ ...existing, name: cleaned.value, namedAt: now });
	if (climb.polyline.length < 2 || !(climb.lengthM > 0))
		return err('This climb has no stored path to name.');
	const groupId = climbGroupId(climb);
	return ok({
		id: athleteClimbId(groupId),
		name: cleaned.value,
		groupId,
		sourceClimbId: climb.id,
		checkpoints: resampleByDistance(climb.polyline, ATHLETE_CHECKPOINT_SPACING_M),
		lengthM: climb.lengthM,
		namedAt: now
	});
}

/** The catalog view of an athlete-named climb, matched by the same named job. */
export function athleteCatalogEntry(climb: AthleteNamedClimb): NamedClimbCatalogEntry {
	return {
		id: climb.id,
		name: climb.name,
		aliases: [],
		country: '',
		checkpoints: climb.checkpoints,
		lengthM: climb.lengthM,
		source: 'athlete',
		licence: null
	};
}
