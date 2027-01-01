// SPDX-License-Identifier: Apache-2.0
/**
 * @file Simple stand-ins for storage, used by tests.
 */

import { type ID, ok, type Result } from '$lib/shared-kernel/types';
import type { Recording, RecordingAnalysis, RecordingCoverage, WellnessCheckIn } from './model';
import type { AnalysisJob, AnalysisSources, JobChanges } from './jobs';
import type { ThresholdEntry } from './thresholds';
import type { MorningReading } from './morning';
import { type RecordingSummary, summarizeRecording } from './recording-summary';
import { lapStats } from './activity-streams/laps';
import { rangeSummary, splits, timeline } from './activity-streams/timeline';
import { distribution } from './activity-streams/distribution';
import { bestSpans } from './activity-streams/efforts';
import { heartZoneSeconds } from './activity-streams/heart-zones';
import { land } from './activity-streams/land';
import { measuredSummary } from './activity-streams/measured';
import type {
	ActivityStreamsInput,
	ActivityStreamsPort,
	AnalysisJobRepository,
	AnalysisSettled,
	AthleteClimbRepository,
	BodyChoice,
	BodyChoiceStore,
	ClimbRepository,
	ClimbWish,
	ClimbWishRepository,
	HeatmapOverviewRepository,
	MorningReadingRepository,
	NamedClimbAttemptRepository,
	NamedClimbCatalogPort,
	NamedClimbCatalogStatus,
	RecordingAnalysisWriter,
	RecordingCoverageRepository,
	RecordingRepository,
	RecordingSamplesReader,
	SessionEffortWriter,
	ThresholdHistoryRepository,
	WellnessRepository
} from './ports';
import { outlineClimbs, type StoredClimb } from './terrain/rows';
import {
	heatmapDetailId,
	heatmapOverviewId,
	type StoredHeatmapDetail,
	type StoredHeatmapOverview
} from './terrain/heatmap-overview';
import type { NamedClimbCatalogEntry } from './terrain/namedCatalog';
import type { StoredNamedClimbAttempt } from './terrain/namedRows';
import type { AthleteNamedClimb } from './terrain/athleteClimbs';

/** In-memory fake of the recording store for tests; also records session RPE ratings. */
export class MemoryRecordingRepository implements RecordingRepository, SessionEffortWriter {
	private recordings: Map<ID, Recording>;

	/** Snapshot fixtures on entry so later test edits cannot mutate the simulated database. */
	constructor(recordings: readonly Recording[] = []) {
		this.recordings = new Map(
			recordings.map((recording) => [recording.id, structuredClone(recording)])
		);
	}

	/** Match IndexedDB's detached reads and missing-key behavior for review queries. */
	async get(id: ID): Promise<Recording | undefined> {
		return structuredClone(this.recordings.get(id));
	}

	/** Give progress and adaptation queries independent snapshots of the same history. */
	async list(): Promise<Recording[]> {
		return structuredClone([...this.recordings.values()]);
	}

	/** The activities without their curves. */
	async summaries(): Promise<RecordingSummary[]> {
		return (await this.list()).map(summarizeRecording);
	}

	/** Several activities in full. */
	async many(ids: readonly ID[]): Promise<Recording[]> {
		return (await this.list()).filter(({ id }) => ids.includes(id));
	}

	/** Remove the in-memory recording and report whether it existed. */
	async delete(id: ID): Promise<Result<boolean>> {
		return ok(this.recordings.delete(id));
	}

	/** The samples a recording was saved with, for the samples reader fake. */
	samplesOf(id: ID): Recording['samples'] | null {
		return structuredClone(this.recordings.get(id)?.samples ?? null);
	}

	/** Replace only the analysis fields, as the IndexedDB writer does. */
	analyze(id: ID, analysis: RecordingAnalysis): boolean {
		const recording = this.recordings.get(id);
		if (!recording) return false;
		this.recordings.set(id, structuredClone({ ...recording, ...analysis }));
		return true;
	}

	/** Mirror the IndexedDB writer: update only session RPE and report a missing recording. */
	async rate(id: ID, sessionRpe: number | null): Promise<Result<boolean>> {
		const recording = this.recordings.get(id);
		if (!recording) return ok(false);
		this.recordings.set(id, { ...recording, sessionRpe });
		return ok(true);
	}
}

/** In-memory fake of the wellness check-in store for tests. */
export class MemoryWellnessRepository implements WellnessRepository {
	private checkIns = new Map<ID, WellnessCheckIn>();

	/** Starts with these check-ins. */
	constructor(checkIns: readonly WellnessCheckIn[] = []) {
		for (const checkIn of checkIns) this.checkIns.set(checkIn.id, structuredClone(checkIn));
	}

	/** One check-in. */
	async get(id: ID) {
		return structuredClone(this.checkIns.get(id));
	}

	/** Every check-in. */
	async list() {
		return structuredClone([...this.checkIns.values()]);
	}

	/** Save one check-in. */
	async save(checkIn: WellnessCheckIn): Promise<Result<void>> {
		this.checkIns.set(checkIn.id, structuredClone(checkIn));
		return ok(undefined);
	}
}

/** In-memory fake of the morning readings store for tests. */
export class MemoryMorningReadingRepository implements MorningReadingRepository {
	private readings = new Map<ID, MorningReading>();

	/** Starts with these readings. */
	constructor(readings: readonly MorningReading[] = []) {
		for (const reading of readings) this.readings.set(reading.id, structuredClone(reading));
	}

	/** One reading. */
	async get(id: ID) {
		return structuredClone(this.readings.get(id));
	}

	/** Every reading. */
	async list() {
		return structuredClone([...this.readings.values()]);
	}

	/** Save several readings. */
	async saveAll(readings: readonly MorningReading[]): Promise<Result<void>> {
		for (const reading of readings) this.readings.set(reading.id, structuredClone(reading));
		return ok(undefined);
	}
}

/** In-memory fake of the athlete's recording coverage statement for tests. */
export class MemoryRecordingCoverageRepository implements RecordingCoverageRepository {
	constructor(private coverage: RecordingCoverage | null = null) {}

	/** What the athlete said; null when they said nothing. */
	async get(): Promise<Result<RecordingCoverage | null>> {
		return ok(structuredClone(this.coverage));
	}

	/** Save what the athlete said. */
	async save(coverage: RecordingCoverage): Promise<Result<void>> {
		this.coverage = structuredClone(coverage);
		return ok(undefined);
	}

	/** Forget what the athlete said. */
	async clear(): Promise<Result<void>> {
		this.coverage = null;
		return ok(undefined);
	}
}

/** In-memory fake of the dated threshold history for tests. */
export class MemoryThresholdHistoryRepository implements ThresholdHistoryRepository {
	private entries = new Map<ID, ThresholdEntry>();

	/** Starts with these entries. */
	constructor(entries: readonly ThresholdEntry[] = []) {
		for (const entry of entries) this.entries.set(entry.id, structuredClone(entry));
	}

	/** One entry. */
	async get(id: ID) {
		return structuredClone(this.entries.get(id));
	}

	/** Every entry. */
	async list() {
		return structuredClone([...this.entries.values()]);
	}

	/** Save one entry. */
	async save(entry: ThresholdEntry): Promise<Result<void>> {
		this.entries.set(entry.id, structuredClone(entry));
		return ok(undefined);
	}

	/** Change several entries in one go. */
	async update(
		ids: readonly ID[],
		change: (stored: ThresholdEntry | undefined, id: ID) => ThresholdEntry | null
	): Promise<Result<number>> {
		let written = 0;
		for (const id of ids) {
			const next = change(structuredClone(this.entries.get(id)), id);
			if (!next) continue;
			this.entries.set(id, structuredClone(next));
			written++;
		}
		return ok(written);
	}

	/** Take one entry away. */
	async remove(id: ID): Promise<Result<boolean>> {
		return ok(this.entries.delete(id));
	}
}

/** In-memory settled state; `wrote` plays a write to an activity, a track or a job. */
export class MemoryAnalysisSettled implements AnalysisSettled {
	private settled: string | null = null;
	private writes = 0;

	/** Whether nothing is left to do. */
	async holds(version: string): Promise<boolean> {
		return this.settled === version;
	}

	/** Remembers that nothing is left, unless something was written in the meantime. */
	watch(): (version: string) => Promise<void> {
		const before = this.writes;
		return async (version) => {
			if (before === this.writes) this.settled = version;
		};
	}

	/** Plays that something was written. */
	wrote(): void {
		this.writes++;
		this.settled = null;
	}
}

/** In-memory jobs; sources come from the caller so tests control what is stored. */
export class MemoryAnalysisJobRepository implements AnalysisJobRepository {
	private jobs = new Map<ID, AnalysisJob>();

	/** Starts with these jobs. */
	constructor(
		private readSources: () => AnalysisSources = () => ({ performance: [], terrain: [] }),
		jobs: readonly AnalysisJob[] = []
	) {
		for (const job of jobs) this.jobs.set(job.id, structuredClone(job));
	}

	/** Every job. */
	async list(): Promise<Result<AnalysisJob[]>> {
		return ok(structuredClone([...this.jobs.values()]));
	}

	/** Only the jobs that are not done. */
	async unfinished(): Promise<Result<AnalysisJob[]>> {
		return ok(this.rows().filter((job) => job.state !== 'done'));
	}

	/** What there is to work out. */
	async sources(): Promise<Result<AnalysisSources>> {
		return ok(structuredClone(this.readSources()));
	}

	/** Save and remove jobs in one go. */
	async apply(changes: JobChanges): Promise<Result<void>> {
		for (const id of changes.remove) this.jobs.delete(id);
		for (const job of changes.upsert) this.jobs.set(job.id, structuredClone(job));
		return ok(undefined);
	}

	/** Copied rows for assertions. */
	rows(): AnalysisJob[] {
		return structuredClone([...this.jobs.values()]);
	}
}

/** The writer over the in-memory recordings and jobs, with the same all-or-nothing outcome. */
export function memoryRecordingAnalysisWriter(
	recordings: MemoryRecordingRepository,
	jobs: MemoryAnalysisJobRepository
): RecordingAnalysisWriter {
	return {
		/** Stores the numbers of an activity together with its job. */
		async save(recordingId, analysis, job) {
			if (!recordings.analyze(recordingId, analysis)) {
				await jobs.apply({ upsert: [], remove: [job.id] });
				return ok(false);
			}
			await jobs.apply({ upsert: [job], remove: [] });
			return ok(true);
		}
	};
}

/** Samples of the in-memory recordings, as the separate IndexedDB store returns them. */
export function memoryRecordingSamples(
	recordings: MemoryRecordingRepository
): RecordingSamplesReader {
	return {
		/** The samples of one activity. */
		async get(recordingId) {
			return ok(recordings.samplesOf(recordingId) ?? null);
		}
	};
}

/** In-memory body choice store for tests; never chosen reads as null. */
export function memoryBodyChoiceStore(
	initial: BodyChoice | null = null
): BodyChoiceStore & { saved: BodyChoice | null } {
	const store = {
		saved: initial,
		read: () => ok(store.saved),
		/** Remembers the choice. */
		write(choice: BodyChoice) {
			store.saved = choice;
			return ok(undefined);
		}
	};
	return store;
}

/**
 * In-process activity streams for use-case tests: the same pure functions the worker runs,
 * plus a count of the inputs it was handed so tests can see what crossed the boundary.
 */
export function memoryActivityStreams(): ActivityStreamsPort & { inputs: ActivityStreamsInput[] } {
	const inputs: ActivityStreamsInput[] = [];
	return {
		inputs,
		/** The average per lap, worked out right here instead of in a background worker. */
		async laps(input, lapSteps) {
			inputs.push(input);
			return ok(lapStats(input.samples, input.steps ?? [], input.targets, lapSteps));
		},
		/** The lines for the activity chart. */
		async timeline(input, budget) {
			inputs.push(input);
			return ok(timeline(input.samples, input.targets, input.steps, budget));
		},
		/** The table per kilometre. */
		async splits(input, length) {
			inputs.push(input);
			return ok(splits(input.samples, input.targets, length));
		},
		/** The best efforts and totals that were measured. */
		async measured(input, ftp) {
			inputs.push(input);
			return ok(measuredSummary(input.samples, ftp));
		},
		/** The averages of chosen parts of the activity. */
		async ranges(input, spans) {
			inputs.push(input);
			return ok(spans.map(({ from, to }) => rangeSummary(input.samples, input.targets, from, to)));
		},
		/** The best average for each length of time. */
		async bests(input, durations) {
			inputs.push(input);
			return ok(bestSpans(input.samples, durations));
		},
		/** The time in each heart-rate zone. */
		async heartZones(input, zones) {
			inputs.push(input);
			return ok(heartZoneSeconds(input.samples, zones));
		},
		/** The landscape drawn around the route. */
		async land(input, points) {
			inputs.push(input);
			return ok(land(points));
		},
		/** The dots of power against heart rate. */
		async distribution(input, budget) {
			inputs.push(input);
			return ok(distribution(input.samples, budget));
		}
	};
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
