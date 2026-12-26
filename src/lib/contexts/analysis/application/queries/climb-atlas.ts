// SPDX-License-Identifier: Apache-2.0
/**
 * @file Collects all climbs for the climbs page: the known ones, and the ones only this athlete rode.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { haversineMetres } from '$lib/shared-kernel/distance';
import type { TrackRepository, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type { ClimbWishRepository, RecordingRepository, StoredClimb } from '../../domain/ports';
import {
	atlasAreas,
	joinAtlas,
	type AtlasArea,
	type AtlasClimb,
	type AtlasGround,
	type ClimbAtlasPort,
	type ClimbRides
} from '../../domain/terrain/atlas';
import type { StoredNamedClimbAttempt } from '../../domain/terrain/namedRows';
import { climbGroupId, measuredClimbs, representative } from '../../domain/terrain/rows';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import {
	climbHills,
	coversRoadOf,
	path,
	readClimbList,
	type ClimbListDependencies
} from './climbs';

export type { AtlasArea, AtlasClimb, AtlasGround, ClimbRoad } from '../../domain/terrain/atlas';

/** Everything the climbs page draws and lists. */
export type ClimbAtlas = Readonly<{
	/** All climbs. */
	climbs: readonly AtlasClimb[];
	/** Areas ridden in, most rides first, then the others, most climbs first. */
	areas: readonly AtlasArea[];
	/** Set when the catalog could not be read; the athlete's own climbs still show. */
	catalogError: string | null;
}>;

/** What the climbs page reads. */
export type ClimbAtlasDependencies = Omit<Required<ClimbListDependencies>, 'tracks'> &
	Readonly<{
		/** The list of known climbs. */
		atlas: ClimbAtlasPort;
		/** Tells when each ride began. */
		trackStarts: TrackStartReader;
		/** The climbs the athlete wants to ride. */
		wishes: Pick<ClimbWishRepository, 'list'>;
	}>;

/** The latest known date, or null when none is known. */
const latest = (dates: readonly (number | undefined)[]) =>
	dates.reduce<number | null>(
		(last, date) => (date !== undefined && (last === null || date > last) ? date : last),
		null
	);

/** Only a full ascent from the foot has a comparable time; a late join is shorter. */
const isLate = (attempt: StoredNamedClimbAttempt) => (attempt.joinedM ?? 0) > 0;

/** Counts the rides on each climb, with the best time and the last date. */
function ridesPerClimb(
	attempts: readonly StoredNamedClimbAttempt[],
	starts: ReadonlyMap<ID, number>
): Map<ID, ClimbRides> {
	const rides = new Map<ID, ClimbRides>();
	for (const attempt of attempts) {
		const before = rides.get(attempt.namedClimbId);
		const time = isLate(attempt) ? null : attempt.elapsedMs;
		rides.set(attempt.namedClimbId, {
			rides: (before?.rides ?? 0) + 1,
			bestMs: time === null ? (before?.bestMs ?? null) : Math.min(time, before?.bestMs ?? Infinity),
			lastMs: latest([before?.lastMs ?? undefined, starts.get(attempt.trackId)])
		});
	}
	return rides;
}

/**
 * One list of climbs: the catalog with the athlete's rides on it, and the hills only they
 * have. Without the catalog their own climbs still come; a failing store is an error.
 */
export const getClimbAtlas =
	(deps: ClimbAtlasDependencies) => async (): Promise<Result<ClimbAtlas>> => {
		try {
			const [catalog, read, starts, wishes] = await Promise.all([
				deps.atlas.climbs(),
				readClimbList(deps),
				deps.trackStarts.starts(),
				deps.wishes.list()
			]);
			if (!starts.ok) return starts;
			const hills = climbHills(read).map(({ own, members, ...hill }) => ({
				climbId: own.id,
				namedClimbId: hill.namedClimbId,
				rides: members.length,
				bestMs: hill.bestMs,
				lastMs: latest(members.map((member) => starts.value.get(member.trackId))),
				facts: {
					id: `group:${climbGroupId(own)}`,
					name: hill.nameSource === 'auto' ? null : hill.name,
					side: hill.namedVariant,
					aliases: hill.aliases,
					category: own.category,
					lengthM: own.lengthM,
					gainM: own.gain,
					gainSampled: false,
					maxGrade: own.steepest100?.grade ?? null,
					heights: null,
					road: path(own.line)
				}
			}));
			const climbs = joinAtlas(
				catalog.ok ? catalog.value : [],
				ridesPerClimb(read.namedAttempts, starts.value),
				hills,
				new Set(wishes.map(({ id }) => id))
			);
			return ok({
				climbs,
				areas: atlasAreas(climbs),
				catalogError: catalog.ok ? null : catalog.error
			});
		} catch (error) {
			return err(`Cannot read the climbs: ${String(error)}`);
		}
	};

/** One time up a climb. */
export type ClimbTime = Readonly<{
	/** The unique name of this time. */
	id: ID;
	/** The activity it was ridden in; null when only the track or the climb is left. */
	activityId: ID | null;
	/** When it was, in Unix milliseconds; null when unknown. */
	dateMs: number | null;
	/** How long the climb took, in milliseconds; null when unknown. */
	ms: number | null;
	/** Joined partway up, so its time is no best time. */
	late: boolean;
}>;

/** What the times of one climb read. */
export type ClimbTimesDependencies = Pick<
	ClimbAtlasDependencies,
	'climbs' | 'namedAttempts' | 'trackStarts'
> &
	/** The recorded activities. */
	Readonly<{ recordings: Pick<RecordingRepository, 'summaries'> }>;

/** One time up a climb, before its date is looked up. */
type Pass = Readonly<{ id: ID; trackId: ID; ms: number | null; late: boolean }>;

/** Every time up one climb of the atlas, newest first and undated ones last. */
export const getClimbTimes =
	(deps: ClimbTimesDependencies) =>
	async (id: ID): Promise<Result<readonly ClimbTime[]>> => {
		try {
			const group = id.startsWith('group:') ? id.slice('group:'.length) : null;
			let passes: Pass[] = [];
			if (group === null)
				passes = (await deps.namedAttempts.list())
					.filter((attempt) => attempt.namedClimbId === id)
					.map((attempt) => ({ ...attempt, ms: attempt.elapsedMs, late: isLate(attempt) }));
			else {
				const members: StoredClimb[] = measuredClimbs(await deps.climbs.inGroup(group));
				const own = members.length ? representative(members) : null;
				passes = members.map((member) => ({
					id: member.id,
					trackId: member.trackId,
					ms: member.elapsedMs ?? null,
					late: own !== null && !coversRoadOf(member, own)
				}));
			}
			if (!passes.length) return ok([]);
			const [starts, recordings] = await Promise.all([
				deps.trackStarts.starts(),
				deps.recordings.summaries()
			]);
			if (!starts.ok) return starts;
			const activities = new Map(
				recordings.flatMap((row) => (row.trackId ? [[row.trackId, row.id] as const] : []))
			);
			return ok(
				passes
					.map(({ id: pass, trackId, ms, late }) => ({
						id: pass,
						activityId: activities.get(trackId) ?? null,
						dateMs: starts.value.get(trackId) ?? null,
						ms,
						late
					}))
					.sort((a, b) => (b.dateMs ?? -Infinity) - (a.dateMs ?? -Infinity) || 0)
			);
		} catch (error) {
			return err(`Cannot read the times on this climb: ${String(error)}`);
		}
	};

/** Points in a measured height profile, as many as a published one has. */
const HEIGHT_POINTS = 61;
/** Altitude missing over a longer stretch leaves the hill's shape unknown. */
const LONGEST_GAP_M = 200;

/**
 * Heights along one stored ascent in decimetres, at equal distances from foot to top; null when
 * its track is gone, or has no altitude at an end or over a long stretch.
 */
export const getClimbHeights =
	/** Where the climbs and the GPS tracks are kept. */
	(deps: Pick<ClimbListDependencies, 'climbs'> & Readonly<{ tracks: TrackRepository }>) =>
		async (climbId: ID): Promise<Result<Int16Array | null>> => {
			try {
				const climb = await deps.climbs.get(climbId);
				const track = climb && (await deps.tracks.get(climb.trackId));
				if (!climb || !track) return ok(null);
				const along: number[] = [];
				const heights: number[] = [];
				let travelled = 0;
				let last: { lat: number; lng: number } | null = null;
				for (const point of flattenTrack(track).slice(climb.startIdx, climb.endIdx + 1)) {
					if (!point) return ok(null);
					if (last) travelled += haversineMetres(last, point);
					last = point;
					if (point.elevation == null) {
						if (!along.length) return ok(null);
						continue;
					}
					if (travelled - (along.at(-1) ?? 0) > LONGEST_GAP_M) return ok(null);
					along.push(travelled);
					heights.push(point.elevation);
				}
				if (along.length < 2 || travelled <= 0 || along.at(-1) !== travelled) return ok(null);
				let k = 1;
				return ok(
					Int16Array.from({ length: HEIGHT_POINTS }, (_, i) => {
						const x = (i / (HEIGHT_POINTS - 1)) * travelled;
						while (k < along.length - 1 && along[k] < x) k++;
						const t = (x - along[k - 1]) / (along[k] - along[k - 1] || 1);
						const height =
							heights[k - 1] + (heights[k] - heights[k - 1]) * Math.min(1, Math.max(0, t));
						return Math.round(height * 10);
					})
				);
			} catch (error) {
				return err(`Cannot read the heights of this climb: ${String(error)}`);
			}
		};

/** The land, rivers and towns under the climbs. */
export const getClimbGround = (atlas: ClimbAtlasPort) => (): Promise<Result<AtlasGround>> =>
	atlas.ground();
