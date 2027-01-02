// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists climbs, gives them a name and compares the times the athlete rode them.
 */

import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { extent } from '$lib/shared-kernel/arrays';
import type { Track, TrackRepository, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type {
	AthleteClimbRepository,
	AthleteNamedClimb,
	ClimbRepository,
	NamedClimbAttemptRepository,
	RecordingRepository,
	RecordingSamplesReader
} from '../../domain/ports';
import {
	climbGroupId as groupOf,
	groupClimbs,
	measuredClimbs,
	representative,
	type ClimbOutline,
	type StoredClimb
} from '../../domain/terrain/rows';
import type { StoredNamedClimbAttempt } from '../../domain/terrain/namedRows';
import { isAthleteClimbId } from '../../domain/terrain/athleteClimbs';
import type { ClimbCategory } from '../../domain/terrain/stats';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import { readClimbBandProfile, type ClimbBandProfile } from './track-profile';

/** Narrow the stored climbs to one track; absent lists them all. */
export type ClimbFilter = Readonly<{ trackId?: ID }>;

/** Which climbs a list holds. */
export type ClimbListFilter = Readonly<{
	/** Words to look for in the name. */
	search?: string;
	/** How heavy the climb must be. */
	category?: ClimbCategory | 'all' | null;
	/** The shortest length, in metres. */
	minDistanceM?: number;
	/** The longest length, in metres. */
	maxDistanceM?: number;
	/** True for only climbs with a real name. */
	named?: boolean;
}>;

/** Everything a climb list can sort by. */
export type ClimbSortKey =
	'name' | 'category' | 'distance' | 'gain' | 'avgGrade' | 'timesClimbed' | 'bestTime';

/** Sort a climb list by one value, ascending unless asked otherwise. */
export type ClimbSort = Readonly<{ key: ClimbSortKey; direction?: 'asc' | 'desc' }>;

/** One climb group as a list shows it. */
export type ClimbSummaryDto = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** The GPS track it was found on. */
	trackId: ID;
	/** The group this entry represents; a list holds one entry per group. */
	groupId: ID;
	/** The name on screen. */
	name: string;
	/** How heavy it is. */
	category: ClimbCategory;
	/** Its length, in metres. */
	distanceM: number;
	/** Metres climbed. */
	gainM: number;
	/** The average steepness, in percent. */
	avgGrade: number;
	/** How many times it was climbed. */
	timesClimbed: number;
	/** The best time, in milliseconds; null when unknown. */
	bestTimeMs: number | null;
	/** How far north it is, in degrees; null when unknown. */
	lat: number | null;
	/** How far east it is, in degrees; null when unknown. */
	lng: number | null;
	/** Its line on the map. */
	polyline: readonly LatLng[];
	/** True for a catalog or athlete name, false for the made-up "Climb N". */
	named: boolean;
	/** Where the name comes from. */
	nameSource: ClimbNameSource;
	/** Which side of the climb it is; null when there is one side. */
	namedVariant: string | null;
}>;

/** Where a climb's displayed name comes from. */
export type ClimbNameSource = 'catalog' | 'athlete' | 'auto';

/** Full read-only detail needed by the climb profile and map. */
export type ClimbDetailDto = Readonly<{
	/** The climb. */
	climb: StoredClimb;
	/** The name on screen. */
	name: string;
	/** Where the name comes from. */
	nameSource: ClimbNameSource;
	/** Which side of the climb it is; null when there is one side. */
	namedVariant: string | null;
	/** How many times it was climbed. */
	timesClimbed: number;
	/** The best time, in milliseconds; null when unknown. */
	bestTimeMs: number | null;
	/** The climb alone with grade bands; null without a saved track or measured altitude. */
	profile: ClimbBandProfile | null;
}>;

/** One ride over a climb; unmeasured channels stay null. */
export type ClimbAttemptDto = Readonly<{
	/** The unique name of this ride over the climb. */
	id: ID;
	/** The activity it was ridden in; null when only the track or the climb is left. */
	activityId: ID | null;
	/** When the ride started; null without a saved track or dated recording. */
	dateMs: number | null;
	/** How long it took, in milliseconds; null when unknown. */
	durationMs: number | null;
	/** Average power, in watts; null when unknown. */
	avgPowerW: number | null;
	/** Highest power, in watts; null when unknown. */
	maxPowerW: number | null;
	/** Average speed, in metres per second; null when unknown. */
	avgSpeedMps: number | null;
	/** Average heart rate; null when unknown. */
	avgHrBpm: number | null;
	/** Metres climbed per hour; null when unknown. */
	vamMPerHour: number | null;
}>;

/**
 * What the climb overview reads; tracks, named attempts and own climbs add names and dates
 * when supplied.
 */
export type ClimbListDependencies = Readonly<{
	/** Where the climbs are kept. */
	climbs: ClimbRepository;
	/** Where the GPS tracks are kept. */
	tracks?: TrackRepository;
	/** Where the rides over known climbs are kept. */
	namedAttempts?: NamedClimbAttemptRepository;
	/** Where the athlete's own names are kept. */
	athleteClimbs?: AthleteClimbRepository;
}>;

/** What one climb page reads: the climb with its track. */
export type ClimbDetailDependencies = Readonly<{
	/** Where the climbs are kept. */
	climbs: ClimbRepository;
	/** Where the GPS tracks are kept. */
	tracks: TrackRepository;
	/** Where the rides over known climbs are kept. */
	namedAttempts?: NamedClimbAttemptRepository;
	/** Where the athlete's own names are kept. */
	athleteClimbs?: AthleteClimbRepository;
}>;

/** What the attempts on one climb read: the climb, the tracks and the recorded samples. */
export type ClimbAttemptDependencies = Readonly<{
	/** Where the climbs are kept. */
	climbs: ClimbRepository;
	/** Where the GPS tracks are kept. */
	tracks: TrackRepository;
	/** Where the activities are kept. */
	recordings: RecordingRepository;
	/** Where the second-by-second measurements are kept. */
	samples: RecordingSamplesReader;
}>;

/** Read the stored climbs of every analyzed track, optionally narrowed to one track. */
export const readClimbs =
	(climbs: ClimbRepository) =>
	async (filter?: ClimbFilter): Promise<Result<StoredClimb[]>> => {
		try {
			const rows = measuredClimbs(await climbs.list());
			return ok(filter?.trackId ? rows.filter((row) => row.trackId === filter.trackId) : rows);
		} catch (error) {
			return err(`Cannot read climbs: ${String(error)}`);
		}
	};

/**
 * Each climb's 1-based position along its own track, for the made-up "Climb N". Built
 * once per read, so naming every climb stays linear in the number of climbs.
 */
function climbPositions(rows: readonly ClimbOutline[]): ReadonlyMap<ID, number> {
	const byTrack = new Map<ID, ClimbOutline[]>();
	for (const row of rows) {
		const local = byTrack.get(row.trackId);
		if (local) local.push(row);
		else byTrack.set(row.trackId, [row]);
	}
	const positions = new Map<ID, number>();
	for (const local of byTrack.values()) {
		local.sort((a, b) => a.startIdx - b.startIdx);
		local.forEach((row, index) => positions.set(row.id, index + 1));
	}
	return positions;
}

/** The word a climb without a name gets, before its number. */
const CLIMB: Record<Locale, string> = { en: 'Climb', fr: 'Ascension', nl: 'Klim' };

/** Auto-name a climb from its position when no catalog pass overlaps it. */
const climbName = (climb: ClimbOutline, positions: ReadonlyMap<ID, number>): string =>
	`${CLIMB[getLocale()]} ${positions.get(climb.id) ?? 1}`;

/** A named pass over a detected climb, and how well it fits: 1 when they are the same stretch. */
type NamedPass = Readonly<{ attempt: StoredNamedClimbAttempt; fit: number }>;

/**
 * The named pass that fits a detected climb best, among those with at least half of their
 * fixes on it. One road can hold several named climbs (the upper Muur and the full ascent
 * from Brugstraat), so the closest in extent names it, not the first found.
 */
function bestPass(
	climb: ClimbOutline,
	attempts: readonly StoredNamedClimbAttempt[]
): NamedPass | null {
	let best: NamedPass | null = null;
	for (const attempt of attempts) {
		const overlap =
			Math.min(climb.endIdx, attempt.endIdx) - Math.max(climb.startIdx, attempt.startIdx) + 1;
		const attemptLength = attempt.endIdx - attempt.startIdx + 1;
		if (overlap < Math.ceil(attemptLength * 0.5)) continue;
		const fit = overlap / (climb.endIdx - climb.startIdx + 1 + attemptLength - overlap);
		if (!best || fit > best.fit) best = { attempt, fit };
	}
	return best;
}

/** The named pass that names a detected climb at query time, or null. */
export const namedFor = (
	climb: ClimbOutline,
	attempts: readonly StoredNamedClimbAttempt[]
): StoredNamedClimbAttempt | null =>
	bestPass(
		climb,
		attempts.filter((attempt) => attempt.trackId === climb.trackId)
	)?.attempt ?? null;

/** Named passes by the track they were ridden on: only those can lie on a climb of it. */
type Passes = ReadonlyMap<ID, readonly StoredNamedClimbAttempt[]>;
/** Sorts the rides over known climbs by their GPS track. */
function byTrack(attempts: readonly StoredNamedClimbAttempt[]): Passes {
	const passes = new Map<ID, StoredNamedClimbAttempt[]>();
	for (const attempt of attempts) {
		const same = passes.get(attempt.trackId);
		if (same) same.push(attempt);
		else passes.set(attempt.trackId, [attempt]);
	}
	return passes;
}
/** The pass among them that fits the climb best, or null. */
const passOver = (climb: ClimbOutline, passes: Passes) =>
	bestPass(climb, passes.get(climb.trackId) ?? []);

/** Named passes and the athlete's own names, read once per projection. */
type Naming = Readonly<{
	/** Rides over climbs from the list of known climbs. */
	catalog: Passes;
	/** Rides over climbs the athlete named. */
	athlete: Passes;
	/** Current athlete names by ID and by the climb group they name. */
	athleteById: ReadonlyMap<ID, AthleteNamedClimb>;
	/** The athlete's names by group of climbs. */
	athleteByGroup: ReadonlyMap<ID, AthleteNamedClimb>;
	/** Each climb's position along its track, for the made-up "Climb N". */
	positions: ReadonlyMap<ID, number>;
}>;

/** Prepares everything that can name a climb. */
function naming(
	rows: readonly ClimbOutline[],
	attempts: readonly StoredNamedClimbAttempt[],
	athleteClimbs: readonly AthleteNamedClimb[]
): Naming {
	const athleteById = new Map(athleteClimbs.map((climb) => [climb.id, climb]));
	return {
		catalog: byTrack(attempts.filter((attempt) => !isAthleteClimbId(attempt.namedClimbId))),
		// A pass over a name since removed waits for its rerun; it no longer names anything.
		athlete: byTrack(attempts.filter((attempt) => athleteById.has(attempt.namedClimbId))),
		athleteById,
		athleteByGroup: new Map(athleteClimbs.map((climb) => [climb.groupId, climb])),
		positions: climbPositions(rows)
	};
}

/** The displayed name a catalog pass gives. */
const catalogName = (pass: StoredNamedClimbAttempt) =>
	({
		name: pass.name,
		nameSource: 'catalog',
		namedVariant: pass.variant,
		namedClimbId: pass.namedClimbId,
		aliases: pass.aliases
	}) as const;

/**
 * A catalog pass names a climb first; then the athlete's name for its group, then an
 * athlete-named pass over it (current name, not the one stored with the pass), and
 * only then the made-up "Climb N".
 */
function resolveName(
	climb: ClimbOutline,
	names: Naming
): Readonly<{
	/** The name on screen. */
	name: string;
	/** Where the name comes from. */
	nameSource: ClimbNameSource;
	/** Which side of the climb it is; null when there is one side. */
	namedVariant: string | null;
	/** The catalog climb that gave the name, or null. */
	namedClimbId: ID | null;
	/** Other names for the same climb. */
	aliases: readonly string[];
}> {
	const catalog = passOver(climb, names.catalog)?.attempt;
	if (catalog) return catalogName(catalog);
	const own =
		names.athleteByGroup.get(groupOf(climb)) ??
		names.athleteById.get(passOver(climb, names.athlete)?.attempt.namedClimbId ?? '');
	if (own)
		return {
			name: own.name,
			nameSource: 'athlete',
			namedVariant: null,
			namedClimbId: null,
			aliases: []
		};
	return {
		name: climbName(climb, names.positions),
		nameSource: 'auto',
		namedVariant: null,
		namedClimbId: null,
		aliases: []
	};
}

/** The athlete's own names for climbs. */
const readAthleteClimbs = (repository?: AthleteClimbRepository) =>
	repository ? repository.list() : Promise.resolve([]);

/**
 * The measured climbs on these tracks. A faint climb counts when its hill was measured on any
 * ride, so the groups of faint ones are looked up beyond these tracks.
 */
async function measuredOn(climbs: ClimbRepository, trackIds: readonly ID[]) {
	const rows = await climbs.ofTracks(trackIds);
	const known = new Set(rows.filter((row) => !row.faint).map(groupOf));
	const unsure = new Set(rows.map(groupOf).filter((group) => !known.has(group)));
	const others = await Promise.all([...unsure].map((group) => climbs.inGroup(group)));
	const hills = new Set(measuredClimbs(others.flat()).map(groupOf));
	return rows.filter((row) => known.has(groupOf(row)) || hills.has(groupOf(row)));
}

/**
 * Every ascent of the groups these climbs belong to, and every climb on the tracks of those
 * ascents, which the made-up names count along. Reads only those rows, not every climb.
 */
async function readGroups(
	climbs: ClimbRepository,
	of: readonly StoredClimb[]
): Promise<{ members: StoredClimb[]; rows: StoredClimb[] }> {
	const groups = await Promise.all([...new Set(of.map(groupOf))].map((id) => climbs.inGroup(id)));
	const members = measuredClimbs(groups.flat());
	for (const climb of of) if (!members.some((row) => row.id === climb.id)) members.push(climb);
	const tracks = [...new Set(members.map((row) => row.trackId))];
	return { members, rows: await measuredOn(climbs, tracks) };
}

/** The shorter of two ascents must be this share of the longer one to compare their times. */
const COMPARABLE_LENGTH = 0.8;

/** Whether an ascent covers at least nearly as much road as the one it is timed against. */
export const coversRoadOf = (ascent: ClimbOutline, reference: ClimbOutline): boolean =>
	ascent.lengthM >= COMPARABLE_LENGTH * reference.lengthM;

/**
 * Fastest measured ascent of a group. A group also holds ascents joined partway up, so one
 * much shorter than the `reference` is no best time for it; nor is one without a time.
 */
function bestTime(members: readonly ClimbOutline[], reference: ClimbOutline): number | null {
	const timed = members
		.filter((member) => coversRoadOf(member, reference))
		.map((member) => member.elapsedMs)
		.filter((value): value is number => value != null);
	return extent(timed)?.[0] ?? null;
}

/**
 * A group's displayed name: the best fitting catalog pass over any of its ascents, then the
 * athlete's name for the group or one of its passes, then the representative's made-up
 * "Climb N". Members are tried in ID order, so the choice stays stable across reads.
 */
function resolveGroupName(
	members: readonly ClimbOutline[],
	names: Naming,
	own: ClimbOutline
): ReturnType<typeof resolveName> {
	const ordered = [...members].sort((a, b) => (a.id < b.id ? -1 : 1));
	let catalog: NamedPass | null = null;
	for (const member of ordered) {
		const pass = passOver(member, names.catalog);
		if (pass && (!catalog || pass.fit > catalog.fit)) catalog = pass;
	}
	if (catalog) return catalogName(catalog.attempt);
	for (const member of ordered) {
		const resolved = resolveName(member, names);
		if (resolved.nameSource === 'athlete') return resolved;
	}
	return resolveName(own, names);
}

/**
 * One overview entry per climb group: the representative ascent's measured stats next to
 * the group's ascent count and best time, so a hill ridden many times is listed once.
 * `gainSumM` sums every ascent's gain for the overview's total-gain strip.
 */
function summarizeGroup(
	members: readonly ClimbOutline[],
	names: Naming
): ClimbSummaryDto & { aliases: readonly string[]; gainSumM: number } {
	const own = representative(members);
	const polyline = path(own.line);
	const first = polyline[0];
	const resolved = resolveGroupName(members, names, own);
	return {
		id: own.id,
		trackId: own.trackId,
		groupId: groupOf(own),
		name: resolved.name,
		named: resolved.nameSource !== 'auto',
		nameSource: resolved.nameSource,
		namedVariant: resolved.namedVariant,
		aliases: resolved.aliases,
		category: own.category,
		distanceM: own.lengthM,
		gainM: own.gain,
		avgGrade: own.avgGrade,
		timesClimbed: members.length,
		bestTimeMs: bestTime(members, own),
		lat: first?.lat ?? null,
		lng: first?.lng ?? null,
		polyline,
		gainSumM: members.reduce((sum, member) => sum + member.gain, 0)
	};
}

/** The stored line as points; empty when the climb has no path. */
export const path = (line: Float64Array = new Float64Array()): LatLng[] =>
	Array.from({ length: line.length / 2 }, (_, i) => ({ lat: line[2 * i], lng: line[2 * i + 1] }));

/** The public DTO, without the search-only aliases and the summed gain. */
function toDto({
	aliases: _aliases,
	gainSumM: _gainSumM,
	...summary
}: ClimbSummaryDto & { aliases: readonly string[]; gainSumM: number }): ClimbSummaryDto {
	return summary;
}

/** Rank category badges deterministically; uncategorized climbs sort behind named categories. */
const categoryRank = (category: ClimbCategory): number =>
	({ HC: 0, 'Cat 1': 1, 'Cat 2': 2, 'Cat 3': 3, 'Cat 4': 4, null: 5 })[category ?? 'null'];

/** Reject non-finite drawer bounds so malformed UI input cannot create negative windows. */
const finiteFilterValue = (value: number | undefined) =>
	value != null && Number.isFinite(value) ? value : undefined;

/** Every climb with what names it, read once per projection. */
export type ClimbRead = Readonly<{
	/** The climbs. */
	rows: readonly ClimbOutline[];
	/** The rides over known climbs. */
	namedAttempts: readonly StoredNamedClimbAttempt[];
	/** The names the athlete gave. */
	athleteClimbs: readonly AthleteNamedClimb[];
}>;

/** Reads the climbs and everything that can name them. */
export async function readClimbList(
	deps: Omit<ClimbListDependencies, 'tracks'>
): Promise<ClimbRead> {
	const [rows, namedAttempts, athleteClimbs] = await Promise.all([
		deps.climbs.outlines(),
		deps.namedAttempts ? deps.namedAttempts.list() : Promise.resolve([]),
		readAthleteClimbs(deps.athleteClimbs)
	]);
	return { rows, namedAttempts, athleteClimbs };
}

/** One climb group with its name, its representative ascent and its best comparable time. */
export type ClimbHill = ReturnType<typeof resolveName> &
	/** The climb that stands for the group, all climbs in the group, and the best time. */
	Readonly<{ own: ClimbOutline; members: readonly ClimbOutline[]; bestMs: number | null }>;

/** Every climb group of one read, named; the climbs page joins them with the catalog. */
export function climbHills({ rows, namedAttempts, athleteClimbs }: ClimbRead): ClimbHill[] {
	const names = naming(rows, namedAttempts, athleteClimbs);
	return [...groupClimbs(rows).values()].map((members) => {
		const own = representative(members);
		return {
			...resolveGroupName(members, names, own),
			own,
			members,
			bestMs: bestTime(members, own)
		};
	});
}

/** Filter and sort one read of the climbs; null numeric values always sort last. */
function listClimbs(
	{ rows: climbRows, namedAttempts, athleteClimbs }: ClimbRead,
	filter: ClimbListFilter,
	sort: ClimbSort
): { climbs: ClimbSummaryDto[]; total: number; totalGainM: number } {
	const groups = groupClimbs(climbRows);
	const names = naming(climbRows, namedAttempts, athleteClimbs);
	const search = filter.search?.trim().toLocaleLowerCase();
	const minDistanceM = finiteFilterValue(filter.minDistanceM);
	const maxDistanceM = finiteFilterValue(filter.maxDistanceM);
	// One entry per group: the same hill ridden on many rides is listed once.
	const entries = [...groups.values()].map((members) => summarizeGroup(members, names));
	const searched = entries
		.filter((climb) => {
			if (!search) return true;
			return (
				climb.name.toLocaleLowerCase().includes(search) ||
				climb.aliases.some((alias) => alias.toLocaleLowerCase().includes(search))
			);
		})
		.filter((climb) => {
			if (filter.named === undefined) return true;
			return climb.named === filter.named;
		})
		.filter((climb) => {
			if (filter.category === undefined || filter.category === 'all') return true;
			if (filter.category === null) return climb.category == null;
			return climb.category === filter.category;
		})
		.filter((climb) => minDistanceM == null || climb.distanceM >= minDistanceM)
		.filter((climb) => maxDistanceM == null || climb.distanceM <= maxDistanceM);
	const summaries: ClimbSummaryDto[] = searched.map(toDto);
	const direction = sort.direction === 'asc' ? 1 : -1;
	summaries.sort((a, b) => {
		let left: string | number | null;
		let right: string | number | null;
		switch (sort.key) {
			case 'name':
				left = a.name;
				right = b.name;
				break;
			case 'category':
				left = categoryRank(a.category);
				right = categoryRank(b.category);
				break;
			case 'distance':
				left = a.distanceM;
				right = b.distanceM;
				break;
			case 'gain':
				left = a.gainM;
				right = b.gainM;
				break;
			case 'avgGrade':
				left = a.avgGrade;
				right = b.avgGrade;
				break;
			case 'timesClimbed':
				left = a.timesClimbed;
				right = b.timesClimbed;
				break;
			case 'bestTime':
				left = a.bestTimeMs;
				right = b.bestTimeMs;
				break;
		}
		if (left === right) return 0;
		if (left == null) return 1;
		if (right == null) return -1;
		if (typeof left === 'string' && typeof right === 'string')
			return left.localeCompare(right) * direction;
		return ((left as number) > (right as number) ? 1 : -1) * direction;
	});
	return {
		climbs: summaries,
		total: groups.size,
		totalGainM: searched.reduce((sum, climb) => sum + climb.gainSumM, 0)
	};
}

/** Filter and sort every local climb group; null numeric values always sort last. */
export const getClimbs =
	(deps: ClimbListDependencies) =>
	async (
		filter: ClimbListFilter = {},
		sort: ClimbSort = { key: 'distance', direction: 'desc' }
	): Promise<Result<readonly ClimbSummaryDto[]>> => {
		try {
			return ok(listClimbs(await readClimbList(deps), filter, sort).climbs);
		} catch (error) {
			return err(`Cannot read climb list: ${String(error)}`);
		}
	};

/** Read one climb and its track profile bracket; the map draws the climb alone. */
export const getClimb =
	(deps: ClimbDetailDependencies) =>
	async (id: ID): Promise<Result<ClimbDetailDto | null>> => {
		try {
			const climb = await deps.climbs.get(id);
			if (!climb) return ok(null);
			const [{ members, rows }, track, namedAttempts, athleteClimbs] = await Promise.all([
				readGroups(deps.climbs, [climb]),
				deps.tracks.get(climb.trackId),
				deps.namedAttempts ? deps.namedAttempts.list() : Promise.resolve([]),
				readAthleteClimbs(deps.athleteClimbs)
			]);
			// The group's name, as the overview shows it: another ride may be the one that has it.
			const resolved = resolveGroupName(members, naming(rows, namedAttempts, athleteClimbs), climb);
			return ok({
				climb,
				name: resolved.name,
				nameSource: resolved.nameSource,
				namedVariant: resolved.namedVariant,
				timesClimbed: members.length,
				bestTimeMs: bestTime(members, climb),
				profile: track ? readClimbBandProfile(track, climb) : null
			});
		} catch (error) {
			return err(`Cannot read climb ${id}: ${String(error)}`);
		}
	};

/** One climb as ridden on one activity, beside the ride before it over the same climb. */
export type RideClimbDto = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** The name on screen. */
	name: string;
	/** Inclusive fix indexes in the track's flattened points, to place it on the ride. */
	startIdx: number;
	/** The last point of the climb on the track. */
	endIdx: number;
	/** Its length, in metres. */
	distanceM: number;
	/** Metres climbed. */
	gainM: number;
	/** The average steepness, in percent. */
	avgGrade: number;
	/** How long it took, in milliseconds; null when unknown. */
	durationMs: number | null;
	/** The last timed ascent on an earlier ride; null when there is none. */
	previous: Readonly<{ durationMs: number; dateMs: number }> | null;
}>;

/** What the climbs of one ride read: the stored climbs, their names and when rides started. */
export type RideClimbDependencies = Omit<ClimbListDependencies, 'tracks'> &
	/** Tells when each ride began. */
	Readonly<{ trackStarts: TrackStartReader }>;

/**
 * The climbs of one ride in the order ridden, each with the last ascent on an earlier ride.
 * Rides without a known start cannot be called earlier, so they are never compared with.
 */
export const getRideClimbs =
	(deps: RideClimbDependencies) =>
	async (trackId: ID): Promise<Result<readonly RideClimbDto[]>> => {
		try {
			const own = await measuredOn(deps.climbs, [trackId]);
			if (!own.length) return ok([]);
			const [{ members: ascents, rows }, starts, namedAttempts, athleteClimbs] = await Promise.all([
				readGroups(deps.climbs, own),
				deps.trackStarts.starts(),
				deps.namedAttempts ? deps.namedAttempts.list() : Promise.resolve([]),
				readAthleteClimbs(deps.athleteClimbs)
			]);
			if (!starts.ok) return starts;
			const names = naming(rows, namedAttempts, athleteClimbs);
			const groups = groupClimbs(ascents);
			const startedAt = starts.value.get(trackId);
			return ok(
				own
					.sort((a, b) => a.startIdx - b.startIdx)
					.map((climb) => {
						const members = groups.get(groupOf(climb)) ?? [climb];
						let previous: RideClimbDto['previous'] = null;
						for (const member of members) {
							const dateMs = starts.value.get(member.trackId);
							if (member.trackId === trackId || member.elapsedMs == null) continue;
							// A time over much less or much more road says nothing about this one.
							if (!coversRoadOf(member, climb) || !coversRoadOf(climb, member)) continue;
							if (dateMs === undefined || startedAt === undefined || dateMs >= startedAt) continue;
							if (!previous || dateMs > previous.dateMs)
								previous = { durationMs: member.elapsedMs, dateMs };
						}
						return {
							id: climb.id,
							name: resolveGroupName(members, names, climb).name,
							startIdx: climb.startIdx,
							endIdx: climb.endIdx,
							distanceM: climb.lengthM,
							gainM: climb.gain,
							avgGrade: climb.avgGrade,
							durationMs: climb.elapsedMs ?? null,
							previous
						};
					})
			);
		} catch (error) {
			return err(`Cannot read the climbs of this ride: ${String(error)}`);
		}
	};

/** Arithmetic mean for measured values only; an empty channel remains null, never zero. */
function mean(values: readonly number[]): number | null {
	if (!values.length) return null;
	return values.reduce((total, value) => total + value, 0) / values.length;
}

/** Maximum for a measured channel; no max is reported when the channel has no readings. */
function max(values: readonly number[]): number | null {
	return extent(values)?.[1] ?? null;
}

/** Convert relative session timestamps to the track clock while preserving already absolute fixtures. */
function absoluteSampleTime(track: Track, at: number): number {
	return at < track.startedAt ? track.startedAt + at : at;
}

/** The newest attempts one climb's page reads; more would keep a phone busy for seconds. */
const MAX_ATTEMPTS = 200;

/** Aggregate one ride's ride-over-climb measurements into a sortable, null-safe attempt row. */
export const getClimbAttempts =
	(deps: ClimbAttemptDependencies) =>
	async (id: ID): Promise<Result<readonly ClimbAttemptDto[]>> => {
		try {
			const climb = await deps.climbs.get(id);
			if (!climb) return ok([]);
			const [stored, recordings] = await Promise.all([
				deps.climbs.inGroup(groupOf(climb)),
				deps.recordings.summaries()
			]);
			const members = [...stored];
			if (!members.some((row) => row.id === climb.id)) members.push(climb);
			const attempts: ClimbAttemptDto[] = [];
			/** The ride read last: laps of one hill follow each other, and all rides at once fill a phone. */
			let open: { id: ID | null; track: Track | undefined } = { id: null, track: undefined };
			const byTrack = new Map(recordings.map((row) => [row.trackId, row]));
			/** When the athlete climbed it; unknown sorts last. */
			const climbedAt = ({ trackId }: { trackId: ID }) =>
				byTrack.get(trackId)?.recordedAt ?? -Infinity;
			members.sort((a, b) => climbedAt(b) - climbedAt(a) || 0);
			for (const candidate of members.slice(0, MAX_ATTEMPTS)) {
				if (open.id !== candidate.trackId)
					open = { id: candidate.trackId, track: await deps.tracks.get(candidate.trackId) };
				const { track } = open;
				const recording = byTrack.get(candidate.trackId);
				const samplesResult = recording
					? await deps.samples.get(recording.id)
					: { ok: true as const, value: null };
				if (!samplesResult.ok) return err(samplesResult.error);
				const samples = samplesResult.value ?? [];
				const points = track ? flattenTrack(track) : [];
				const from = points[candidate.startIdx];
				const to = points[candidate.endIdx];
				// Without the ascent's own seconds nothing is known; the whole ride is not the climb.
				const windowSamples =
					track && from && to
						? samples.filter((sample) => {
								const at = absoluteSampleTime(track, sample.at);
								return at >= from.at && at <= to.at;
							})
						: [];
				const powers = windowSamples
					.map((sample) => sample.power)
					.filter((value): value is number => value != null);
				const speeds = windowSamples
					.map((sample) => sample.speedMps)
					.filter((value): value is number => value != null);
				const hrs = windowSamples
					.map((sample) => sample.hr)
					.filter((value): value is number => value != null);
				// The ascent's own time only: a whole ride's duration is not a climb time.
				const durationMs = candidate.elapsedMs ?? null;
				const dateMs = track?.startedAt || recording?.recordedAt || null;
				const vam =
					durationMs != null && durationMs > 0 ? candidate.gain / (durationMs / 3_600_000) : null;
				attempts.push({
					id: candidate.id,
					activityId: recording?.id ?? null,
					dateMs,
					durationMs,
					avgPowerW: mean(powers),
					maxPowerW: max(powers),
					avgSpeedMps: mean(speeds),
					avgHrBpm: mean(hrs),
					vamMPerHour: vam
				});
			}
			// Newest first; an undated attempt after every dated one.
			attempts.sort((a, b) =>
				a.dateMs === b.dateMs
					? 0
					: a.dateMs === null
						? 1
						: b.dateMs === null
							? -1
							: b.dateMs - a.dateMs
			);
			return ok(attempts);
		} catch (error) {
			return err(`Cannot read climb attempts: ${String(error)}`);
		}
	};
