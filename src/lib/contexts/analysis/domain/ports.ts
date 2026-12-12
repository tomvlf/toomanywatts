// SPDX-License-Identifier: Apache-2.0
import type { ID, Reader, Result } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import type { Recording, RecordingCoverage, WellnessCheckIn } from './model';
import type { StoredClimb, StoredSegment } from './terrain/rows';

export type RecordingRepository = Reader<Recording>;
export type { StoredClimb, StoredSegment, SegmentEffort } from './terrain/rows';

/** Persisted climb rows of all analyzed tracks. */
export interface ClimbRepository extends Reader<StoredClimb> {
	/** Replace every climb row of one track in one batched write; an empty list clears them. */
	replaceForTrack(trackId: ID, climbs: readonly StoredClimb[]): Promise<Result<void>>;
}

/** Persisted recurring segments, with their ridden counts and best efforts. */
export interface SegmentRepository extends Reader<StoredSegment> {
	/** Insert or replace one segment row in one write. */
	save(segment: StoredSegment): Promise<Result<void>>;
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
		async replaceForTrack(trackId, climbs) {
			const kept = stored.filter((row) => row.trackId !== trackId);
			stored.length = 0;
			stored.push(...kept, ...climbs.map((climb) => ({ ...climb })));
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
		async save(segment) {
			const next = [...stored.filter((row) => row.id !== segment.id), { ...segment }];
			stored.length = 0;
			stored.push(...next);
			return ok(undefined);
		},
		rows: () => [...stored]
	};
}

export interface WellnessRepository extends Reader<WellnessCheckIn> {
	/** Insert or replace the check-in for its UTC date. */
	save(checkIn: WellnessCheckIn): Promise<Result<void>>;
}

export interface RecordingCoverageRepository {
	/** Null means the athlete has not declared complete recording coverage. */
	get(): Promise<Result<RecordingCoverage | null>>;
	save(coverage: RecordingCoverage): Promise<Result<void>>;
	/** Withdraw the declaration; earlier evidence becomes incomplete again. */
	clear(): Promise<Result<void>>;
}

export interface SessionEffortWriter {
	/** Set or clear session RPE on a saved recording; false means no such recording exists. */
	rate(recordingId: ID, sessionRpe: number | null): Promise<Result<boolean>>;
}
