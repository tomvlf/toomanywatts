// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '../../domain/ports';
import type { CoachingAdaptationEvidenceDto } from '../dto';

/** Coverage stays false until ingestion can report completeness. */
export type ReadCoachingAdaptationEvidence = (
	from: number,
	through: number
) => Promise<Result<CoachingAdaptationEvidenceDto>>;

/**
 * Project real, dated recordings in an inclusive time window for Coaching. Preserve
 * unknown measurements; neither an undated activity nor a simulation proves adherence.
 */
export const readCoachingAdaptationEvidence =
	(repository: RecordingRepository): ReadCoachingAdaptationEvidence =>
	async (from, through) => {
		if (!Number.isFinite(from) || !Number.isFinite(through) || from > through)
			return err('Adaptation evidence bounds must be finite timestamps in ascending order.');

		try {
			const records = await repository.list();
			const recordings: CoachingAdaptationEvidenceDto['recordings'][number][] = [];
			for (const recording of records) {
				if (recording.simulated) continue;
				const recordedAt = recording.recordedAt;
				if (typeof recordedAt !== 'number' || !Number.isFinite(recordedAt)) continue;
				if (recordedAt < from || recordedAt > through) continue;
				if (!validMeasurements(recording))
					return err(`Recording ${recording.id} contains invalid adaptation measurements.`);
				const measuredHighZone = recording.performance?.measuredHighZone;
				recordings.push({
					id: recording.id,
					...(recording.sport !== undefined && { sport: recording.sport }),
					...(recording.loadMethod && { loadMethod: recording.loadMethod }),
					recordedAt,
					plannedSessionId: recording.plannedSessionId ?? null,
					durationMinutes: recording.durationMinutes ?? null,
					tss: recording.tss ?? null,
					zoneMinutesTotal: recording.zoneMinutesTotal ?? null,
					z1z2Minutes: recording.z1z2Minutes ?? null,
					z4plusMinutes: recording.z4plusMinutes ?? null,
					z5plusMinutes: recording.z5plusMinutes ?? null,
					...(measuredHighZone !== undefined && { measuredHighZone }),
					sessionRpe: recording.sessionRpe ?? null
				});
			}
			// Local history is not guaranteed exhaustive. Empty arrays must not authorize
			// a conclusion that all training was missed or that wellness was normal.
			return ok({
				recordings,
				wellness: [],
				recordingsComplete: false,
				wellnessComplete: false
			});
		} catch (error) {
			return err(`Cannot read adaptation evidence from Analysis: ${describeError(error)}`);
		}
	};

/** Allow sparse legacy rows but block invalid magnitudes before they affect a plan decision. */
function validMeasurements(recording: Awaited<ReturnType<RecordingRepository['list']>>[number]) {
	return [
		recording.durationMinutes,
		recording.tss,
		recording.zoneMinutesTotal,
		recording.z1z2Minutes,
		recording.z4plusMinutes,
		recording.z5plusMinutes,
		recording.sessionRpe
	].every((value) => value === undefined || value === null || (Number.isFinite(value) && value >= 0));
}

/** Retain the storage failure's explanation even for non-Error rejections. */
function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
