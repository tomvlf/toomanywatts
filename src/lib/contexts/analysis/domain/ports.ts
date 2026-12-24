// SPDX-License-Identifier: Apache-2.0
import type { ID, Reader, Result } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { LapStats } from './activity-streams/laps';
import type { RangeSummary, Split, Timeline } from './activity-streams/timeline';
import type { MeasuredSummary } from './activity-streams/measured';
import type { Distribution } from './activity-streams/distribution';
import type { BestSpan } from './activity-streams/efforts';
import type { HeartBounds } from './activity-streams/heart-zones';
import type { Land, LandPoint } from './activity-streams/land';
import type {
	Observation,
	Recording,
	RecordingAnalysis,
	RecordingCoverage,
	WellnessCheckIn
} from './model';
import type { StoredClimb, StoredSegment } from './terrain/rows';
import type { HeatmapSelection, StoredHeatmap } from './terrain/heatmap';
import type { StoredHeatmapLines } from './terrain/heatmap-lines';
import { heatmapLinesCacheId } from './terrain/heatmap-lines';
import type { StoredHeatmapDetail, StoredHeatmapOverview } from './terrain/heatmap-overview';
import { heatmapDetailId, heatmapOverviewId } from './terrain/heatmap-overview';
import type { ClimbGroupMerge } from './terrain/climbGroups';
import type { ThresholdEntry } from './thresholds';
import type { AnalysisJob, AnalysisSources, JobChanges } from './jobs';
import type { NamedClimbCatalogBBox, NamedClimbCatalogEntry } from './terrain/namedCatalog';
import type { NamedClimbAttempt } from './terrain/namedClimbs';
import type { TerrainPoint } from './terrain/climbs';
import type { StoredNamedClimbAttempt } from './terrain/namedRows';
import type { AthleteNamedClimb } from './terrain/athleteClimbs';
import type { MorningReading } from './morning';
export type { MorningReading } from './morning';
export type { StoredNamedClimbAttempt } from './terrain/namedRows';
export type { AthleteNamedClimb } from './terrain/athleteClimbs';
export type { NamedClimbCatalogBBox, NamedClimbCatalogEntry } from './terrain/namedCatalog';

/** Read access to the saved activities. Production: the training reader in persistence. */
export type RecordingRepository = Reader<Recording>;
export type { StoredClimb, StoredSegment, SegmentRide } from './terrain/rows';
export type { AnalysisJob } from './jobs';
export type { HeatCell, HeatmapSelection, StoredHeatmap } from './terrain/heatmap';
/** Cache id builder shared with the storage adapter, so keys can never drift. */
export { heatmapCacheId } from './terrain/heatmap';
export type { StoredHeatmapLines } from './terrain/heatmap-lines';
export { heatmapLinesCacheId } from './terrain/heatmap-lines';
export type { StoredHeatmapDetail, StoredHeatmapOverview } from './terrain/heatmap-overview';
export { heatmapDetailId, heatmapOverviewId } from './terrain/heatmap-overview';

/** Cached heatmap cells, one live entry per sport and resolution. */
export interface HeatmapRepository {
	/** The stored aggregate for this exact input, or null when it was never built or went stale. */
	get(selection: HeatmapSelection, inputHash: string): Promise<Result<StoredHeatmap | null>>;
	/** The live entry of one selection, whatever input it was built from; null when none. */
	latest(selection: HeatmapSelection): Promise<Result<StoredHeatmap | null>>;
	/** Replace the entry for one selection; a changed input hash supersedes the old cells. */
	save(entry: StoredHeatmap): Promise<Result<void>>;
	/** Drop every cached selection; derived data, so no typed confirmation is required. */
	clear(): Promise<Result<void>>;
}

/** In-memory HeatmapRepository for tests: one entry per selection, stale hashes dropped. */
export function memoryHeatmapRepository(): HeatmapRepository & {
	/** Copied rows for assertions. */
	rows(): StoredHeatmap[];
} {
	const stored: StoredHeatmap[] = [];
	const slot = (entry: { sport: string; resolution: number }) =>
		`${entry.resolution}:${entry.sport}`;
	return {
		async get(selection, inputHash) {
			return ok(
				stored.find((row) => slot(row) === slot(selection) && row.inputHash === inputHash) ?? null
			);
		},
		async latest(selection) {
			return ok(stored.find((row) => slot(row) === slot(selection)) ?? null);
		},
		async save(entry) {
			const kept = stored.filter((row) => slot(row) !== slot(entry));
			stored.length = 0;
			stored.push(...kept, { ...entry });
			return ok(undefined);
		},
		async clear() {
			stored.length = 0;
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

/**
 * Cached line heatmap indexes, one live entry per sport. Kept on this device only: the
 * index is derived from the tracks and too large for a backup, so it is rebuilt instead.
 */
export interface HeatmapLineRepository {
	/** The index built from this exact input and version, or null. */
	get(sport: SportId, inputHash: string): Promise<Result<StoredHeatmapLines | null>>;
	/** This sport's live index at the current version, whatever input it was built from. */
	latest(sport: SportId): Promise<Result<StoredHeatmapLines | null>>;
	/** Whether any index is cached at all; false right after an update or a clear. */
	hasAny(): Promise<Result<boolean>>;
	/** Replace this sport's entry; other sports stay. */
	save(entry: StoredHeatmapLines): Promise<Result<void>>;
	/** Drop every cached index; derived data, so no confirmation is required. */
	clear(): Promise<Result<void>>;
}

/**
 * The small overview the heatmap page opens with, one live row per sport, and its street
 * detail in pieces. Derived from the tracks, so it stays on this device, outside backups.
 */
export interface HeatmapOverviewRepository {
	/** Whether the overview for this exact input and version is stored; reads no row. */
	has(sport: SportId, inputHash: string): Promise<Result<boolean>>;
	/** This sport's live overview at the current version, whatever input it was built from. */
	latest(sport: SportId): Promise<Result<StoredHeatmapOverview | null>>;
	/** The sports with an overview at the current version, read from the keys alone. */
	sports(): Promise<Result<readonly SportId[]>>;
	/** One piece of an overview's street detail; null when a newer overview replaced it. */
	detail(overviewId: string, piece: number): Promise<Result<StoredHeatmapDetail | null>>;
	/** Replace this sport's rows in one go, older versions included; other sports stay. */
	save(
		overview: StoredHeatmapOverview,
		details: readonly StoredHeatmapDetail[]
	): Promise<Result<void>>;
	/** Drop every overview and its detail; derived data, so no confirmation is required. */
	clear(): Promise<Result<void>>;
}

/** In-memory HeatmapOverviewRepository for tests: one row per sport. */
export function memoryHeatmapOverviewRepository(): HeatmapOverviewRepository & {
	rows(): StoredHeatmapOverview[];
} {
	const stored = new Map<string, StoredHeatmapOverview>();
	const pieces = new Map<string, readonly StoredHeatmapDetail[]>();
	return {
		async has(sport, inputHash) {
			return ok(stored.get(sport)?.id === heatmapOverviewId(sport, inputHash));
		},
		async latest(sport) {
			const row = stored.get(sport);
			return ok(row?.id.startsWith(heatmapOverviewId(sport, '')) ? row : null);
		},
		async sports() {
			return ok(
				[...stored.values()]
					.filter((row) => row.id.startsWith(heatmapOverviewId(row.sport, '')))
					.map((row) => row.sport)
			);
		},
		async detail(overviewId, piece) {
			const id = heatmapDetailId(overviewId, piece);
			return ok([...pieces.values()].flat().find((row) => row.id === id) ?? null);
		},
		async save(overview, details) {
			stored.set(overview.sport, overview);
			pieces.set(overview.sport, details);
			return ok(undefined);
		},
		async clear() {
			stored.clear();
			pieces.clear();
			return ok(undefined);
		},
		rows: () => [...stored.values()]
	};
}

/** In-memory HeatmapLineRepository for tests: one entry per sport. */
export function memoryHeatmapLineRepository(): HeatmapLineRepository & {
	rows(): StoredHeatmapLines[];
} {
	const stored = new Map<string, StoredHeatmapLines>();
	return {
		async get(sport, inputHash) {
			const row = stored.get(sport);
			return ok(row && row.id === heatmapLinesCacheId(sport, inputHash) ? row : null);
		},
		async latest(sport) {
			const row = stored.get(sport);
			return ok(row && row.id.startsWith(heatmapLinesCacheId(sport, '')) ? row : null);
		},
		async hasAny() {
			return ok(stored.size > 0);
		},
		async save(entry) {
			stored.set(entry.sport, entry);
			return ok(undefined);
		},
		async clear() {
			stored.clear();
			return ok(undefined);
		},
		rows: () => [...stored.values()]
	};
}

/** Persisted climb rows of all analyzed tracks. */
export interface ClimbRepository extends Reader<StoredClimb> {
	/** Every stored climb's ID, read without the climbs' paths. */
	ids(): Promise<ID[]>;
	/** Replace every climb row of one track in one batched write; an empty list clears them. */
	replaceForTrack(
		trackId: ID,
		climbs: readonly StoredClimb[],
		merges?: readonly ClimbGroupMerge[]
	): Promise<Result<void>>;
}

/** Persisted passes over catalog climbs, replaced for one track in a single batch. */
export interface NamedClimbAttemptRepository extends Reader<StoredNamedClimbAttempt> {
	/** Replace all attempts for one track; an empty list clears stale attempts. */
	replaceForTrack(trackId: ID, attempts: readonly StoredNamedClimbAttempt[]): Promise<Result<void>>;
}

/** In-memory NamedClimbAttemptRepository for isolated use-case and projection tests. */
export function memoryNamedClimbAttemptRepository(
	rows: readonly StoredNamedClimbAttempt[] = []
): NamedClimbAttemptRepository & { rows(): StoredNamedClimbAttempt[] } {
	const stored = [...rows];
	return {
		async list() {
			return [...stored];
		},
		async get(id) {
			return stored.find((row) => row.id === id);
		},
		async replaceForTrack(trackId, attempts) {
			const kept = stored.filter((row) => row.trackId !== trackId);
			stored.length = 0;
			stored.push(...kept, ...attempts.map((attempt) => ({ ...attempt })));
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

/** Climbs the athlete named on this device; backed up with the rest of the training data. */
export interface AthleteClimbRepository extends Reader<AthleteNamedClimb> {
	/** Insert or replace one named climb in one write. */
	save(climb: AthleteNamedClimb): Promise<Result<void>>;
	/** Forget one name; its matched attempts go at the next named run. */
	remove(id: ID): Promise<Result<void>>;
}

/** In-memory AthleteClimbRepository for isolated use-case and projection tests. */
export function memoryAthleteClimbRepository(
	rows: readonly AthleteNamedClimb[] = []
): AthleteClimbRepository & { rows(): AthleteNamedClimb[] } {
	const stored = new Map(rows.map((row) => [row.id, row]));
	return {
		async list() {
			return [...stored.values()];
		},
		async get(id) {
			return stored.get(id);
		},
		async save(climb) {
			stored.set(climb.id, { ...climb });
			return ok(undefined);
		},
		async remove(id) {
			stored.delete(id);
			return ok(undefined);
		},
		rows: () => [...stored.values()]
	};
}

/** Same-origin catalog data, loaded only for a track box or explicitly for the name list. */
/** Pure off-thread matcher seam; catalog entries and points never leave the browser. */
export type NamedClimbMatchCompute = (
	points: readonly (TerrainPoint | null)[],
	catalog: readonly NamedClimbCatalogEntry[]
) => Promise<Result<readonly NamedClimbAttempt[]>>;

/**
 * The named-climb catalog: the climbs near a track, or the whole list. Production: the
 * climbs JSON fetched on demand (`named-climb-catalog.http.ts`) plus the athlete-named climbs.
 */
export interface NamedClimbCatalogPort {
	forTrack(box: NamedClimbCatalogBBox): Promise<Result<readonly NamedClimbCatalogEntry[]>>;
	list(): Promise<Result<readonly NamedClimbCatalogEntry[]>>;
}

/** In-memory catalog for tests; no fetch and no implicit fallback catalogue. */
export function memoryNamedClimbCatalog(
	entries: readonly NamedClimbCatalogEntry[] = []
): NamedClimbCatalogPort & { entries(): readonly NamedClimbCatalogEntry[] } {
	return {
		async forTrack() {
			return ok([...entries]);
		},
		async list() {
			return ok([...entries]);
		},
		entries: () => [...entries]
	};
}

/** Persisted recurring segments, with their ridden counts and best efforts. */
export interface SegmentRepository extends Reader<StoredSegment> {
	/** Every stored segment's ID, read without the segments' points. */
	ids(): Promise<ID[]>;
	/** Insert or replace one segment row in one write. */
	save(segment: StoredSegment): Promise<Result<void>>;
	/** Drop the whole ledger before every track is analyzed again in start order. */
	clear(): Promise<Result<void>>;
}

/** In-memory ClimbRepository for tests: replace clears only the named track's rows. */
export function memoryClimbRepository(rows: readonly StoredClimb[] = []): ClimbRepository & {
	/** Copied rows for assertions. */
	rows(): StoredClimb[];
} {
	const stored = [...rows];
	return {
		async list() {
			return [...stored];
		},
		async get(id) {
			return stored.find((row) => row.id === id);
		},
		async ids() {
			return stored.map((row) => row.id);
		},
		async replaceForTrack(trackId, climbs, merges = []) {
			const kept = stored.filter((row) => row.trackId !== trackId);
			const redirects = new Map(merges.map(({ from, to }) => [from, to]));
			const resolve = (group: ID) => {
				const seen = new Set<ID>();
				let current = group;
				while (redirects.has(current) && !seen.has(current)) {
					seen.add(current);
					current = redirects.get(current)!;
				}
				return current;
			};
			stored.length = 0;
			stored.push(
				...kept.map((row) => {
					const previous = row.groupId ?? row.id;
					const groupId = resolve(previous);
					return groupId === previous ? row : { ...row, groupId };
				}),
				...climbs.map((climb) => ({ ...climb }))
			);
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

/** In-memory SegmentRepository for tests: save inserts or replaces by ID. */
export function memorySegmentRepository(rows: readonly StoredSegment[] = []): SegmentRepository & {
	/** Copied rows for assertions. */
	rows(): StoredSegment[];
} {
	const stored = [...rows];
	return {
		async list() {
			return [...stored];
		},
		async get(id) {
			return stored.find((row) => row.id === id);
		},
		async ids() {
			return stored.map((row) => row.id);
		},
		async save(segment) {
			const next = [...stored.filter((row) => row.id !== segment.id), { ...segment }];
			stored.length = 0;
			stored.push(...next);
			return ok(undefined);
		},
		async clear() {
			stored.length = 0;
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

/**
 * The daily wellness check-ins, one per UTC date. Production: `athlete-inputs.idb.ts` in
 * persistence.
 */
export interface WellnessRepository extends Reader<WellnessCheckIn> {
	/** Insert or replace the check-in for its UTC date. */
	save(checkIn: WellnessCheckIn): Promise<Result<void>>;
}

/**
 * Overnight readings per local day (resting HR, HRV, sleep) from a connected service.
 * Production: `athlete-inputs.idb.ts` in persistence.
 */
export interface MorningReadingRepository extends Reader<MorningReading> {
	/** Insert or replace each day's reading in one write. */
	saveAll(readings: readonly MorningReading[]): Promise<Result<void>>;
}

/**
 * The athlete's statement that every session from a date on is recorded here. Production:
 * `athlete-inputs.idb.ts` in persistence.
 */
export interface RecordingCoverageRepository {
	/** Null means the athlete has not declared complete recording coverage. */
	get(): Promise<Result<RecordingCoverage | null>>;
	save(coverage: RecordingCoverage): Promise<Result<void>>;
	/** Withdraw the declaration; earlier evidence becomes incomplete again. */
	clear(): Promise<Result<void>>;
}

/** Store how hard a saved session felt (session RPE). Production: `athlete-inputs.idb.ts`. */
export interface SessionEffortWriter {
	/** Set or clear session RPE on a saved recording; false means no such recording exists. */
	rate(recordingId: ID, sessionRpe: number | null): Promise<Result<boolean>>;
}

/** Dated threshold calibrations entered on Athlete, one per sport and UTC date. */
export interface ThresholdHistoryRepository extends Reader<ThresholdEntry> {
	/** Insert or replace the entry for its sport and date. */
	save(entry: ThresholdEntry): Promise<Result<void>>;
	/** Delete one entry; false means no such entry exists. */
	remove(id: ID): Promise<Result<boolean>>;
}

/** Background analysis bookkeeping: one job per stored recording and track. */
export interface AnalysisJobRepository {
	list(): Promise<Result<AnalysisJob[]>>;
	/** Keys only, never samples or points, of what analysis covers. */
	sources(): Promise<Result<AnalysisSources>>;
	/** Write and delete jobs in one transaction. */
	apply(changes: JobChanges): Promise<Result<void>>;
}

/** Where the analysis queue stores results. Production: `analysis-jobs.idb.ts` in persistence. */
export interface RecordingAnalysisWriter {
	/**
	 * Store one recording's analysis and its finished job in one transaction, so a
	 * crash never leaves a result without its job or the reverse. False means the
	 * recording is gone; its job is then deleted.
	 */
	save(recordingId: ID, analysis: RecordingAnalysis, job: AnalysisJob): Promise<Result<boolean>>;
}

/** One recording's per-second samples, stored apart from its summary row. */
export type RecordingSamples = Readonly<{ id: ID; samples: readonly Observation[] }>;

/** Samples are read only to analyze; lists of recordings never carry them. */
export interface RecordingSamplesReader {
	/** Null when the recording has no stored samples. */
	get(recordingId: ID): Promise<Result<readonly Observation[] | null>>;
}

/**
 * One activity's samples for its detail page, with the workout prescription a ride followed
 * aligned to them by sample index. Foreign data arrives by value: Analysis never reads the
 * ride session itself.
 */
export type ActivityStreamsInput = Readonly<{
	id: ID;
	samples: readonly Observation[];
	targets?: readonly (number | null)[];
	steps?: readonly (number | null)[];
}>;

/** A stretch of the session clock, in seconds since the first sample. */
export type TimeSpan = Readonly<{ from: number; to: number }>;

/** Computations over one activity's samples, off the main thread in the browser. */
export interface ActivityStreamsPort {
	/** Measured stats per lap, laps given by their step index in ride order. */
	laps(
		input: ActivityStreamsInput,
		lapSteps: readonly number[]
	): Promise<Result<(LapStats | null)[]>>;
	/** The activity averaged into at most `budget` buckets, for the timeline chart. */
	timeline(input: ActivityStreamsInput, budget: number): Promise<Result<Timeline>>;
	/** Fixed-length windows of the session clock, for activities without workout laps. */
	splits(input: ActivityStreamsInput, length: number): Promise<Result<Split[]>>;
	/** Whole-activity averages, peaks, NP and seven power zones of the given FTP. */
	measured(input: ActivityStreamsInput, ftp: number | null): Promise<Result<MeasuredSummary>>;
	/** Averages and NP of each span, in the order asked: a selection, or every row of a list. */
	ranges(input: ActivityStreamsInput, spans: readonly TimeSpan[]): Promise<Result<RangeSummary[]>>;
	/** Where the best average power of each duration happened. */
	bests(input: ActivityStreamsInput, durations: readonly number[]): Promise<Result<BestSpan[]>>;
	/** Seconds in each heart rate zone; null without a heart rate reading. */
	heartZones(
		input: ActivityStreamsInput,
		zones: readonly HeartBounds[]
	): Promise<Result<number[] | null>>;
	/** The contour land around the route; null without measured altitudes. */
	land(input: ActivityStreamsInput, points: readonly LandPoint[]): Promise<Result<Land | null>>;
	/** Time in power bins and heart rate against power; null without power readings. */
	distribution(input: ActivityStreamsInput, budget: number): Promise<Result<Distribution | null>>;
}
