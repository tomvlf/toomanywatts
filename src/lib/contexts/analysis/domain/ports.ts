// SPDX-License-Identifier: Apache-2.0
import type { ID, Reader, Result } from '$lib/shared-kernel/types';
import type { Recording, RecordingCoverage, WellnessCheckIn } from './model';
export type RecordingRepository = Reader<Recording>;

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
