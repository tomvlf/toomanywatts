// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { Track, TrackRepository } from '$lib/contexts/outdoor/domain/ports';
import type {
	ClimbRepository,
	RecordingRepository,
	RecordingSamplesReader,
	SegmentRepository
} from '../../domain/ports';
import type { Observation, Recording } from '../../domain/model';
import type { StoredClimb, StoredSegment } from '../../domain/terrain/rows';
import type { ClimbCategory } from '../../domain/terrain/stats';
import { haversineMetres } from '../../domain/terrain/geo';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import { readTrackProfile, type TrackProfile } from './track-profile';

export type ClimbFilter = Readonly<{ trackId?: ID }>;

/** Stable options for the overview's customize drawer and sortable table. */
export type ClimbListFilter = Readonly<{
	search?: string;
	category?: ClimbCategory | 'all' | null;
	minDistanceM?: number;
	maxDistanceM?: number;
}>;

/** Every overview column that the list can sort by. */
export type ClimbSortKey =
	| 'name'
	| 'category'
	| 'distance'
	| 'gain'
	| 'avgGrade'
	| 'timesClimbed'
	| 'bestTime';

export type ClimbSort = Readonly<{ key: ClimbSortKey; direction?: 'asc' | 'desc' }>;

/** One climb row for the overview table and map marker projections. */
export type ClimbSummaryDto = Readonly<{
	id: ID;
	trackId: ID;
	name: string;
	category: ClimbCategory;
	distanceM: number;
	gainM: number;
	avgGrade: number;
	timesClimbed: number;
	bestTimeMs: number | null;
	lat: number | null;
	lng: number | null;
	polyline: readonly LatLng[];
}>;

/** Surrounding saved track context for a climb detail map. */
export type ClimbTrackContextDto = Readonly<{
	id: ID;
	startedAt: number;
	polyline: readonly LatLng[];
}>;

/** Full read-only detail needed by the climb profile and map. */
export type ClimbDetailDto = Readonly<{
	climb: StoredClimb;
	name: string;
	timesClimbed: number;
	bestTimeMs: number | null;
	profile: TrackProfile | null;
	surroundingTracks: readonly ClimbTrackContextDto[];
}>;

/** One ride over a climb, including an honest no-sensor profile for the overlay. */
export type ClimbAttemptDto = Readonly<{
	id: ID;
	dateMs: number;
	durationMs: number | null;
	avgPowerW: number | null;
	maxPowerW: number | null;
	avgSpeedMps: number | null;
	avgHrBpm: number | null;
	vamMPerHour: number | null;
	profile: readonly (Readonly<{ distanceM: number; powerW: number | null; speedMps: number | null }>)[];
}>;

/** Map points are capped because one marker and tooltip cost grows on low-power phones. */
export type ClimbMapPointsDto = Readonly<{
	points: readonly ClimbSummaryDto[];
	capped: boolean;
}>;

export type ClimbListDependencies = Readonly<{
	climbs: ClimbRepository;
	segments: SegmentRepository;
	tracks?: TrackRepository;
}>;

export type ClimbDetailDependencies = Readonly<{
	climbs: ClimbRepository;
	segments: SegmentRepository;
	tracks: TrackRepository;
}>;

export type ClimbAttemptDependencies = Readonly<{
	climbs: ClimbRepository;
	segments: SegmentRepository;
	tracks: TrackRepository;
	recordings: RecordingRepository;
	samples: RecordingSamplesReader;
}>;

/** Read the stored climbs of every analyzed track, optionally narrowed to one track. */
export const readClimbs =
	(climbs: ClimbRepository) =>
	async (filter?: ClimbFilter): Promise<Result<StoredClimb[]>> => {
		try {
			const rows = await climbs.list();
			return ok(filter?.trackId ? rows.filter((row) => row.trackId === filter.trackId) : rows);
		} catch (error) {
			return err(`Cannot read climbs: ${String(error)}`);
		}
	};

/** Approximate the recurring segment represented by a stored climb's measured polyline. */
export function findClimbSegment(
	climb: StoredClimb,
	segments: readonly StoredSegment[]
): StoredSegment | undefined {
	let best: { segment: StoredSegment; distanceM: number } | undefined;
	for (const segment of segments) {
		let nearest = Infinity;
		const sample = (points: readonly LatLng[], budget = 64) =>
			points.filter((_, index) =>
				index === 0 ||
				index === points.length - 1 ||
				index % Math.max(1, Math.ceil(points.length / budget)) === 0
			);
		const climbPoints = sample(climb.polyline);
		const segmentPoints = sample(segment.points);
		for (const climbPoint of climbPoints) {
			for (const segmentPoint of segmentPoints) {
				const distanceM = haversineMetres(climbPoint, segmentPoint);
				if (distanceM < nearest) nearest = distanceM;
			}
		}
		if (nearest <= 30 && (!best || nearest < best.distanceM)) best = { segment, distanceM: nearest };
	}
	return best?.segment;
}

/** Auto-name a climb from its position in one track; renaming is intentionally not stored yet. */
function climbName(trackId: ID, climb: StoredClimb, rows: readonly StoredClimb[]): string {
	const local = rows
		.filter((row) => row.trackId === trackId)
		.sort((a, b) => a.startIdx - b.startIdx);
	const position = local.findIndex((row) => row.id === climb.id);
	return `Climb ${position >= 0 ? position + 1 : 1}`;
}

/** Build a marker/table summary without exposing repositories or raw point streams to UI code. */
function summarizeClimb(
	climb: StoredClimb,
	rows: readonly StoredClimb[],
	segments: readonly StoredSegment[]
): ClimbSummaryDto {
	const segment = findClimbSegment(climb, segments);
	const timed = (segment?.rides ?? [])
		.map((ride) => ride.elapsedMs)
		.filter((value): value is number => value != null);
	const first = climb.polyline[0];
	return {
		id: climb.id,
		trackId: climb.trackId,
		name: climbName(climb.trackId, climb, rows),
		category: climb.category,
		distanceM: climb.lengthM,
		gainM: climb.gain,
		avgGrade: climb.avgGrade,
		timesClimbed: segment?.rides.length ?? 1,
		bestTimeMs: timed.length ? Math.min(...timed) : null,
		lat: first?.lat ?? null,
		lng: first?.lng ?? null,
		polyline: climb.polyline
	};
}

/** Match another track's same climb by measured shape and endpoints; it is a projection fallback. */
function relatedClimbRows(
	climb: StoredClimb,
	rows: readonly StoredClimb[]
): readonly StoredClimb[] {
	const first = climb.polyline[0];
	const last = climb.polyline.at(-1);
	return rows.filter((candidate) => {
		if (candidate.id === climb.id) return true;
		if (Math.abs(candidate.lengthM - climb.lengthM) > Math.max(50, climb.lengthM * 0.05)) return false;
		if (Math.abs(candidate.avgGrade - climb.avgGrade) > 0.75) return false;
		const candidateFirst = candidate.polyline[0];
		const candidateLast = candidate.polyline.at(-1);
		if (!first || !last || !candidateFirst || !candidateLast) return false;
		return (
			haversineMetres(first, candidateFirst) <= 30 &&
			haversineMetres(last, candidateLast) <= 30
		);
	});
}

/** Rank category badges deterministically; uncategorized climbs sort behind named categories. */
const categoryRank = (category: ClimbCategory): number =>
	({ HC: 0, 'Cat 1': 1, 'Cat 2': 2, 'Cat 3': 3, 'Cat 4': 4, null: 5 })[
		category ?? 'null'
	];

/** Reject non-finite drawer bounds so malformed UI input cannot create negative windows. */
const finiteFilterValue = (value: number | undefined) =>
	value != null && Number.isFinite(value) ? value : undefined;

/** Filter and sort every local climb; null numeric values always sort last. */
export const getClimbs =
	(deps: ClimbListDependencies) =>
	async (
		filter: ClimbListFilter = {},
		sort: ClimbSort = { key: 'distance', direction: 'desc' }
	): Promise<Result<readonly ClimbSummaryDto[]>> => {
		try {
			const [climbRows, segmentRows] = await Promise.all([deps.climbs.list(), deps.segments.list()]);
			const search = filter.search?.trim().toLocaleLowerCase();
			const minDistanceM = finiteFilterValue(filter.minDistanceM);
			const maxDistanceM = finiteFilterValue(filter.maxDistanceM);
			const summaries = climbRows
				.map((climb) => summarizeClimb(climb, climbRows, segmentRows))
				.filter((climb) => !search || climb.name.toLocaleLowerCase().includes(search))
				.filter((climb) => {
					if (filter.category === undefined || filter.category === 'all') return true;
					if (filter.category === null) return climb.category == null;
					return climb.category === filter.category;
				})
				.filter((climb) => minDistanceM == null || climb.distanceM >= minDistanceM)
				.filter((climb) => maxDistanceM == null || climb.distanceM <= maxDistanceM);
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
			return ok(summaries);
		} catch (error) {
			return err(`Cannot read climb list: ${String(error)}`);
		}
	};

/** Capped own-track polyline for detail context; it does not alter or store the full track. */
function displayPolyline(track: Track): LatLng[] {
	const points = flattenTrack(track).filter((point): point is NonNullable<typeof point> => point != null);
	if (points.length <= 600) return [...points];
	const step = Math.ceil(points.length / 600);
	return points.filter((_, index) => index % step === 0 || index === points.length - 1);
}

/** Read one climb, its track profile bracket and every tracked context for its recurring rides. */
export const getClimb =
	(deps: ClimbDetailDependencies) =>
	async (id: ID): Promise<Result<ClimbDetailDto | null>> => {
		try {
			const [climb, climbRows, segmentRows] = await Promise.all([
				deps.climbs.get(id),
				deps.climbs.list(),
				deps.segments.list()
			]);
			if (!climb) return ok(null);
			const track = await deps.tracks.get(climb.trackId);
			const segment = findClimbSegment(climb, segmentRows);
			const contextIds = new Set<ID>([climb.trackId]);
			for (const ride of segment?.rides ?? []) contextIds.add(ride.trackId);
			for (const related of relatedClimbRows(climb, climbRows)) contextIds.add(related.trackId);
			const tracks = await Promise.all(
				[...contextIds].slice(0, 20).map((trackId) => deps.tracks.get(trackId))
			);
			const surroundingTracks = tracks
				.filter((item): item is Track => item != null)
				.map((item) => ({
					id: item.id,
					startedAt: item.startedAt,
					polyline: displayPolyline(item)
				}));
			const timed = (segment?.rides ?? [])
				.map((ride) => ride.elapsedMs)
				.filter((value): value is number => value != null);
			const related = relatedClimbRows(climb, climbRows);
			const timesClimbed =
				Math.max(segment?.rides.length ?? 0, related.length) || 1;
			return ok({
				climb,
				name: climbName(climb.trackId, climb, climbRows),
				timesClimbed,
				bestTimeMs: timed.length ? Math.min(...timed) : null,
				profile: track ? readTrackProfile(track, climbRows.filter((row) => row.trackId === track.id)) : null,
				surroundingTracks
			});
		} catch (error) {
			return err(`Cannot read climb ${id}: ${String(error)}`);
		}
	};

/** Project a capped marker list for the overview map; the UI keeps its Leaflet cluster budget. */
export const getClimbMapPoints =
	(deps: { climbs: ClimbRepository; segments: SegmentRepository; maxPoints?: number }) =>
	async (): Promise<Result<ClimbMapPointsDto>> => {
		try {
			const [rows, segments] = await Promise.all([deps.climbs.list(), deps.segments.list()]);
			const summaries = rows.map((climb) => summarizeClimb(climb, rows, segments));
			const maxPoints = Math.max(1, Math.min(deps.maxPoints ?? 200, 200));
			return ok({ points: summaries.slice(0, maxPoints), capped: summaries.length > maxPoints });
		} catch (error) {
			return err(`Cannot read climb map points: ${String(error)}`);
		}
	};

/** Arithmetic mean for measured values only; an empty channel remains null, never zero. */
function mean(values: readonly number[]): number | null {
	if (!values.length) return null;
	return values.reduce((total, value) => total + value, 0) / values.length;
}

/** Maximum for a measured channel; no max is reported when the channel has no readings. */
function max(values: readonly number[]): number | null {
	return values.length ? Math.max(...values) : null;
}

/** Match a recurring climb to the best same-track row using geometry and measured shape. */
function closestClimb(track: Track, climb: StoredClimb, candidates: readonly StoredClimb[]): StoredClimb {
	const first = climb.polyline[0];
	if (!first) return climb;
	let best = candidates[0] ?? climb;
	let bestScore = Infinity;
	for (const candidate of candidates) {
		const candidateFirst = candidate.polyline[0];
		if (!candidateFirst) continue;
		const distanceM =
			haversineMetres(candidateFirst, first) +
			haversineMetres(
				candidate.polyline.at(-1) ?? candidateFirst,
				climb.polyline.at(-1) ?? first
			);
		const score =
			distanceM +
			Math.abs(candidate.lengthM - climb.lengthM) * 0.05 +
			Math.abs(candidate.avgGrade - climb.avgGrade) * 10;
		if (score < bestScore) {
			best = candidate;
			bestScore = score;
		}
	}
	return candidates.some((candidate) => candidate.trackId === track.id) ? best : climb;
}

/** Resolve a recording only when it explicitly links to the attempt's track. */
function findRecording(
	recordings: readonly Recording[],
	trackId: ID
): Recording | undefined {
	return recordings.find((recording) => recording.trackId === trackId);
}

/** Convert relative session timestamps to the track clock while preserving already absolute fixtures. */
function absoluteSampleTime(track: Track, at: number): number {
	return at < track.startedAt ? track.startedAt + at : at;
}

/** Flatten a capped attempt profile with measured power/speed only; missing channels stay null. */
function attemptProfile(
	track: Track,
	climb: StoredClimb,
	samples: readonly Observation[]
): readonly (Readonly<{ distanceM: number; powerW: number | null; speedMps: number | null }>)[] {
	const points = flattenTrack(track);
	const window = points.slice(climb.startIdx, climb.endIdx + 1);
	let travelled = 0;
	let previous: NonNullable<(typeof points)[number]> | undefined;
	const output: { distanceM: number; powerW: number | null; speedMps: number | null }[] = [];
	const orderedSamples = [...samples].sort(
		(a, b) => absoluteSampleTime(track, a.at) - absoluteSampleTime(track, b.at)
	);
	const nearestSample = (at: number): Observation | undefined => {
		if (!orderedSamples.length) return undefined;
		let low = 0;
		let high = orderedSamples.length - 1;
		while (low < high) {
			const middle = (low + high) >> 1;
			const middleTime = absoluteSampleTime(track, orderedSamples[middle].at);
			if (middleTime < at) low = middle + 1;
			else high = middle;
		}
		const left = orderedSamples[Math.max(0, low - 1)];
		const right = orderedSamples[low];
		const leftDelta = Math.abs(absoluteSampleTime(track, left.at) - at);
		const rightDelta = Math.abs(absoluteSampleTime(track, right.at) - at);
		return leftDelta <= rightDelta ? left : right;
	};
	for (const point of window) {
		if (!point) continue;
		if (previous) travelled += haversineMetres(previous, point);
		previous = point;
		const nearest = nearestSample(point.at);
		output.push({
			distanceM: travelled,
			powerW: nearest?.power ?? null,
			speedMps: nearest?.speedMps ?? null
		});
		if (output.length >= 600) break;
	}
	return output;
}

/** Aggregate one ride's ride-over-climb measurements into a sortable, null-safe attempt row. */
export const getClimbAttempts =
	(deps: ClimbAttemptDependencies) =>
	async (id: ID): Promise<Result<readonly ClimbAttemptDto[]>> => {
		try {
			const climb = await deps.climbs.get(id);
			if (!climb) return ok([]);
			const [climbRows, segmentRows, recordings] = await Promise.all([
				deps.climbs.list(),
				deps.segments.list(),
				deps.recordings.list()
			]);
			const segment = findClimbSegment(climb, segmentRows);
			const rideMap = new Map(
				(segment?.rides ?? []).slice(0, 200).map((ride) => [ride.trackId, ride])
			);
			for (const related of relatedClimbRows(climb, climbRows)) {
				if (rideMap.has(related.trackId)) continue;
				const track = await deps.tracks.get(related.trackId);
				rideMap.set(related.trackId, {
					trackId: related.trackId,
					startedAt: track?.startedAt ?? 0,
					elapsedMs: null
				});
			}
			if (!rideMap.size)
				rideMap.set(climb.trackId, { trackId: climb.trackId, startedAt: 0, elapsedMs: null });
			const rideEntries = [...rideMap.values()].slice(0, 200);
			const attempts: ClimbAttemptDto[] = [];
			for (const ride of rideEntries) {
				const track = await deps.tracks.get(ride.trackId);
				const recording = findRecording(recordings, ride.trackId);
				const candidate = track
					? closestClimb(
							track,
							climb,
							climbRows.filter((row) => row.trackId === ride.trackId)
						)
					: climb;
				const samplesResult = recording ? await deps.samples.get(recording.id) : { ok: true as const, value: null };
				if (!samplesResult.ok) return err(samplesResult.error);
				const samples = samplesResult.value ?? [];
				const windowSamples =
					track && candidate
						? (() => {
								const points = flattenTrack(track);
								const from = points[candidate.startIdx];
								const to = points[candidate.endIdx];
								if (!from || !to) return samples;
								const relativeFrom = from.at;
								const relativeTo = to.at;
								return samples.filter((sample) => {
									const at = absoluteSampleTime(track, sample.at);
									return at >= relativeFrom && at <= relativeTo;
								});
							})()
						: samples;
				const powers = windowSamples
					.map((sample) => sample.power)
					.filter((value): value is number => value != null);
				const speeds = windowSamples
					.map((sample) => sample.speedMps)
					.filter((value): value is number => value != null);
				const hrs = windowSamples
					.map((sample) => sample.hr)
					.filter((value): value is number => value != null);
				const durationMs =
					ride.elapsedMs ??
					(recording?.durationMinutes != null ? recording.durationMinutes * 60_000 : null) ??
					(track && track.segments.flatMap((segment) => segment.points).length >= 2
						? (() => {
								const points = track.segments.flatMap((segment) => segment.points);
								const duration = points.at(-1)!.at - points[0].at;
								return duration > 0 ? duration : null;
							})()
						: null);
				const dateMs =
					ride.startedAt ||
					recording?.recordedAt ||
					track?.startedAt ||
					0;
				const vam =
					durationMs != null && durationMs > 0
						? (candidate.gain / (durationMs / 3_600_000))
						: null;
				attempts.push({
					id: ride.trackId,
					dateMs,
					durationMs,
					avgPowerW: mean(powers),
					maxPowerW: max(powers),
					avgSpeedMps: mean(speeds),
					avgHrBpm: mean(hrs),
					vamMPerHour: vam,
					profile: track ? attemptProfile(track, candidate, windowSamples) : []
				});
			}
			attempts.sort((a, b) => b.dateMs - a.dateMs);
			return ok(attempts);
		} catch (error) {
			return err(`Cannot read climb attempts: ${String(error)}`);
		}
	};
