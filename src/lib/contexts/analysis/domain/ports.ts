// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the analysis needs from the outside: storage, files and background workers. Tests use simple
 * stand-ins.
 */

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
import { outlineClimbs, type ClimbOutline, type StoredClimb } from './terrain/rows';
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
import type { RecordingSummary } from './recording-summary';
export type { MorningReading } from './morning';
export type { StoredNamedClimbAttempt } from './terrain/namedRows';
export type { AthleteNamedClimb } from './terrain/athleteClimbs';
export type { NamedClimbCatalogBBox, NamedClimbCatalogEntry } from './terrain/namedCatalog';

/**
 * Access to the saved activities. `list` reads every curve of every activity, so only a
 * page that compares all curves may use it. Production: the training reader in persistence.
 */
export interface RecordingRepository extends Reader<Recording> {
	/** Every activity without its curves: for lists, load, history and finding IDs. */
	summaries(): Promise<RecordingSummary[]>;
	/** These activities in full; an ID that is gone is left out. */
	many(ids: readonly ID[]): Promise<Recording[]>;
	/** Delete an activity and its owned local data; false means the activity is already gone. */
	delete(id: ID): Promise<Result<boolean>>;
}
/** The making of the summaries and outlines, shared with the storage that keeps them. */
export { SUMMARY_SHAPE, summarizeRecording, type RecordingSummary } from './recording-summary';
export { OUTLINE_SHAPE, outlineClimbs, outlinePages } from './terrain/rows';
export type { ClimbOutline, StoredClimb } from './terrain/rows';
export { jobId } from './jobs';
export type { AnalysisJob } from './jobs';

/**
 * Remembers across app starts that background analysis had nothing left to do, so a start
 * need not compare every activity with its jobs. Any write to an activity, a track or a job
 * ends that state. `version` names the analysis code that settled it.
 */
export interface AnalysisSettled {
	/** Whether nothing was left to do for this version. */
	holds(version: string): Promise<boolean>;
	/** Call before looking for work; the result remembers the state unless a write came since. */
	watch(): (version: string) => Promise<void>;
}
export type { StoredHeatmapDetail, StoredHeatmapOverview } from './terrain/heatmap-overview';
/** Id builders shared with the storage adapter, so keys can never drift. */
export { heatmapDetailId, heatmapOverviewId } from './terrain/heatmap-overview';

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
	/** Everything stored, for tests to look at. */
	rows(): StoredHeatmapOverview[];
} {
	const stored = new Map<string, StoredHeatmapOverview>();
	const pieces = new Map<string, readonly StoredHeatmapDetail[]>();
	return {
		/** True when the stored map was made from exactly these activities. */
		async has(sport, inputHash) {
			return ok(stored.get(sport)?.id === heatmapOverviewId(sport, inputHash));
		},
		/** The newest stored map of a sport. */
		async latest(sport) {
			const row = stored.get(sport);
			return ok(row?.id.startsWith(heatmapOverviewId(sport, '')) ? row : null);
		},
		/** The sports that have a stored map. */
		async sports() {
			return ok(
				[...stored.values()]
					.filter((row) => row.id.startsWith(heatmapOverviewId(row.sport, '')))
					.map((row) => row.sport)
			);
		},
		/** One detailed piece of the map, for when it is zoomed in. */
		async detail(overviewId, piece) {
			const id = heatmapDetailId(overviewId, piece);
			return ok([...pieces.values()].flat().find((row) => row.id === id) ?? null);
		},
		/** Stores a map with its detailed pieces. */
		async save(overview, details) {
			stored.set(overview.sport, overview);
			pieces.set(overview.sport, details);
			return ok(undefined);
		},
		/** Removes all maps. */
		async clear() {
			stored.clear();
			pieces.clear();
			return ok(undefined);
		},
		rows: () => [...stored.values()]
	};
}

/** Persisted climb rows of all analyzed tracks. */
export interface ClimbRepository extends Reader<StoredClimb> {
	/** Every measured climb without its path, except one per hill: for the lists. */
	outlines(): Promise<ClimbOutline[]>;
	/** Every ascent of one climb group, without reading the other climbs. */
	inGroup(groupId: ID): Promise<StoredClimb[]>;
	/** Every climb on these tracks, without reading the other tracks' climbs. */
	ofTracks(trackIds: readonly ID[]): Promise<StoredClimb[]>;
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
		/** All attempts on named climbs. */
		async list() {
			return [...stored];
		},
		/** One attempt. */
		async get(id) {
			return stored.find((row) => row.id === id);
		},
		/** Replaces all attempts of one track, so working it out twice never counts double. */
		async replaceForTrack(trackId, attempts) {
			const kept = stored.filter((row) => row.trackId !== trackId);
			stored.length = 0;
			stored.push(...kept, ...attempts.map((attempt) => ({ ...attempt })));
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

/** A catalog climb the athlete wants to ride. */
export type ClimbWish = Readonly<{
	/** Catalog climb ID. */
	id: ID;
	/** When it was put on the list, in Unix ms. */
	savedAt: number;
}>;

/** The climbs the athlete wants to ride; backed up with the rest of the training data. */
export interface ClimbWishRepository {
	/** Every climb on the list. */
	list(): Promise<ClimbWish[]>;
	/** Put a climb on the list. */
	save(wish: ClimbWish): Promise<Result<void>>;
	/** Take a climb off the list. */
	remove(id: ID): Promise<Result<void>>;
}

/**
 * An activity the athlete deleted, so an import in the background does not bring it back. Its
 * ID is its start and sport (`activityIdentity`), as the same ride has another ID elsewhere.
 */
export type DeletedActivity = Readonly<{
	/** The start and sport in one. */
	id: string;
	/** When the activity began, in Unix milliseconds. */
	startedAt: number;
	sport: SportId;
}>;

/** In-memory ClimbWishRepository for isolated tests. */
export function memoryClimbWishRepository(rows: readonly ClimbWish[] = []): ClimbWishRepository {
	const stored = new Map(rows.map((row) => [row.id, row]));
	return {
		list: async () => [...stored.values()],
		/** Puts a climb on the list of climbs to ride. */
		async save(wish) {
			stored.set(wish.id, wish);
			return ok(undefined);
		},
		/** Takes a climb off that list. */
		async remove(id) {
			stored.delete(id);
			return ok(undefined);
		}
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
		/** The climbs the athlete named. */
		async list() {
			return [...stored.values()];
		},
		/** One climb the athlete named. */
		async get(id) {
			return stored.get(id);
		},
		/** Stores a named climb. */
		async save(climb) {
			stored.set(climb.id, { ...climb });
			return ok(undefined);
		},
		/** Removes a named climb. */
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
	/** The known climbs near a track. */
	forTrack(box: NamedClimbCatalogBBox): Promise<Result<readonly NamedClimbCatalogEntry[]>>;
	/** All known climbs. */
	list(): Promise<Result<readonly NamedClimbCatalogEntry[]>>;
	/**
	 * Which catalog this install holds: the version of its list and how many climbs it
	 * names, so Settings can show it. Unavailable offline is an error, never an empty
	 * catalog posing as success.
	 */
	describe(): Promise<Result<NamedClimbCatalogStatus>>;
}

/** What the catalog's manifest says about itself, as the status shows it. */
export interface NamedClimbCatalogStatus {
	/** The version of the catalog list, changed whenever its content changes. */
	version: string;
	/** How many climbs the catalog names. */
	count: number;
	/** How many country packs hold them. */
	packs: number;
}

/** In-memory catalog for tests; no fetch and no implicit fallback catalogue. */
export function memoryNamedClimbCatalog(
	entries: readonly NamedClimbCatalogEntry[] = [],
	status: NamedClimbCatalogStatus = { version: 'memory', count: entries.length, packs: 1 }
): NamedClimbCatalogPort & { entries(): readonly NamedClimbCatalogEntry[] } {
	return {
		/** The climbs that may lie on a track; this stand-in gives all of them. */
		async forTrack() {
			return ok([...entries]);
		},
		/** All climbs in the catalog. */
		async list() {
			return ok([...entries]);
		},
		/** The status this stand-in was given. */
		async describe() {
			return ok({ ...status });
		},
		entries: () => [...entries]
	};
}

/** In-memory ClimbRepository for tests: replace clears only the named track's rows. */
export function memoryClimbRepository(rows: readonly StoredClimb[] = []): ClimbRepository & {
	/** Copied rows for assertions. */
	rows(): StoredClimb[];
} {
	const stored = [...rows];
	return {
		/** All climbs found on the athlete's tracks. */
		async list() {
			return [...stored];
		},
		/** One climb. */
		async get(id) {
			return stored.find((row) => row.id === id);
		},
		/** The climbs with only the shape needed to compare them. */
		async outlines() {
			return outlineClimbs(stored);
		},
		/** All rides of the same hill. */
		async inGroup(groupId) {
			return stored.filter((row) => (row.groupId ?? row.id) === groupId);
		},
		/** The climbs of these tracks. */
		async ofTracks(trackIds) {
			return stored.filter((row) => trackIds.includes(row.trackId));
		},
		/** The ids of all climbs. */
		async ids() {
			return stored.map((row) => row.id);
		},
		/** Replaces all climbs of one track and joins hills that turn out to be the same. */
		async replaceForTrack(trackId, climbs, merges = []) {
			const kept = stored.filter((row) => row.trackId !== trackId);
			const redirects = new Map(merges.map(({ from, to }) => [from, to]));
			/** Follows the joined groups to the one that is left. */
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
	/** Save what the athlete said. */
	save(coverage: RecordingCoverage): Promise<Result<void>>;
	/** Withdraw the declaration; earlier evidence becomes incomplete again. */
	clear(): Promise<Result<void>>;
}

/** Store how hard a saved session felt (session RPE). Production: `athlete-inputs.idb.ts`. */
export interface SessionEffortWriter {
	/** Set or clear session RPE on a saved recording; false means no such recording exists. */
	rate(recordingId: ID, sessionRpe: number | null): Promise<Result<boolean>>;
}

/** The figure the Athlete page draws: a woman or a man. */
export type BodyChoice = 'woman' | 'man';

/**
 * The chosen figure, kept on this device in localStorage: outside backups, cleared by the local
 * erase. Never chosen reads as null; anything unknown counts as never chosen.
 */
export interface BodyChoiceStore {
	/** The chosen figure; null when none was chosen. */
	read(): Result<BodyChoice | null>;
	/** Remember the chosen figure. */
	write(choice: BodyChoice): Result<void>;
}

/** Dated threshold calibrations entered on Athlete, one per sport and UTC date. */
export interface ThresholdHistoryRepository extends Reader<ThresholdEntry> {
	/** Insert or replace the entry for its sport and date. */
	save(entry: ThresholdEntry): Promise<Result<void>>;
	/**
	 * Read and rewrite several entries in one transaction, so no other save falls between. A
	 * change that returns null leaves that entry alone. Returns how many were written.
	 */
	update(
		ids: readonly ID[],
		change: (stored: ThresholdEntry | undefined, id: ID) => ThresholdEntry | null
	): Promise<Result<number>>;
	/** Delete one entry; false means no such entry exists. */
	remove(id: ID): Promise<Result<boolean>>;
}

/** Background analysis bookkeeping: one job per stored recording and track. */
export interface AnalysisJobRepository {
	/** Every piece of work. */
	list(): Promise<Result<AnalysisJob[]>>;
	/** Only the pending and failed jobs, without reading the finished ones. */
	unfinished(): Promise<Result<AnalysisJob[]>>;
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
	/** The unique name of the activity. */
	id: ID;
	/** The measurements, second by second. */
	samples: readonly Observation[];
	/** The power that was asked at each second. */
	targets?: readonly (number | null)[];
	/** The step of the workout at each second. */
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
