// SPDX-License-Identifier: Apache-2.0
import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Recording, RecordingCoverage, WellnessCheckIn } from './model';
import type { ThresholdEntry } from './thresholds';
import type {
	RecordingCoverageRepository,
	RecordingRepository,
	SessionEffortWriter,
	ThresholdHistoryRepository,
	WellnessRepository
} from './ports';

export class MemoryRecordingRepository implements RecordingRepository, SessionEffortWriter {
	private recordings: Map<ID, Recording>;

	/** Snapshot fixtures on entry so later test edits cannot mutate the simulated database. */
	constructor(recordings: readonly Recording[] = []) {
		this.recordings = new Map(recordings.map((recording) => [recording.id, structuredClone(recording)]));
	}

	/** Match IndexedDB's detached reads and missing-key behavior for review queries. */
	async get(id: ID): Promise<Recording | undefined> {
		return structuredClone(this.recordings.get(id));
	}

	/** Give progress and adaptation queries independent snapshots of the same history. */
	async list(): Promise<Recording[]> {
		return structuredClone([...this.recordings.values()]);
	}

	/** Mirror the IndexedDB writer: update only session RPE and report a missing recording. */
	async rate(id: ID, sessionRpe: number | null): Promise<Result<boolean>> {
		const recording = this.recordings.get(id);
		if (!recording) return ok(false);
		this.recordings.set(id, { ...recording, sessionRpe });
		return ok(true);
	}
}

export class MemoryWellnessRepository implements WellnessRepository {
	private checkIns = new Map<ID, WellnessCheckIn>();

	constructor(checkIns: readonly WellnessCheckIn[] = []) {
		for (const checkIn of checkIns) this.checkIns.set(checkIn.id, structuredClone(checkIn));
	}

	async get(id: ID) {
		return structuredClone(this.checkIns.get(id));
	}

	async list() {
		return structuredClone([...this.checkIns.values()]);
	}

	async save(checkIn: WellnessCheckIn): Promise<Result<void>> {
		this.checkIns.set(checkIn.id, structuredClone(checkIn));
		return ok(undefined);
	}
}

export class MemoryRecordingCoverageRepository implements RecordingCoverageRepository {
	constructor(private coverage: RecordingCoverage | null = null) {}

	async get(): Promise<Result<RecordingCoverage | null>> {
		return ok(structuredClone(this.coverage));
	}

	async save(coverage: RecordingCoverage): Promise<Result<void>> {
		this.coverage = structuredClone(coverage);
		return ok(undefined);
	}

	async clear(): Promise<Result<void>> {
		this.coverage = null;
		return ok(undefined);
	}
}

export class MemoryThresholdHistoryRepository implements ThresholdHistoryRepository {
	private entries = new Map<ID, ThresholdEntry>();

	constructor(entries: readonly ThresholdEntry[] = []) {
		for (const entry of entries) this.entries.set(entry.id, structuredClone(entry));
	}

	async get(id: ID) {
		return structuredClone(this.entries.get(id));
	}

	async list() {
		return structuredClone([...this.entries.values()]);
	}

	async save(entry: ThresholdEntry): Promise<Result<void>> {
		this.entries.set(entry.id, structuredClone(entry));
		return ok(undefined);
	}

	async remove(id: ID): Promise<Result<boolean>> {
		return ok(this.entries.delete(id));
	}
}
