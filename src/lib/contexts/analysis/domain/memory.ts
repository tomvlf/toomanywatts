// SPDX-License-Identifier: Apache-2.0
/**
 * @file Simple stand-ins for storage, used by tests.
 */

import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Recording, RecordingAnalysis, RecordingCoverage, WellnessCheckIn } from './model';
import type { AnalysisJob, AnalysisSources, JobChanges } from './jobs';
import type { ThresholdEntry } from './thresholds';
import type { MorningReading } from './morning';
import { summarizeRecording, type RecordingSummary } from './recording-summary';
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
	RecordingAnalysisWriter,
	RecordingSamplesReader,
	RecordingCoverageRepository,
	RecordingRepository,
	SessionEffortWriter,
	MorningReadingRepository,
	ThresholdHistoryRepository,
	WellnessRepository,
	BodyChoiceStore,
	BodyChoice
} from './ports';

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
