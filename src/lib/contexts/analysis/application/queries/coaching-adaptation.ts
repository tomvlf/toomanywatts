// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	MorningReadingRepository,
	RecordingCoverageRepository,
	RecordingRepository,
	WellnessRepository
} from '../../domain/ports';
import type { CoachingAdaptationEvidenceDto } from '../dto';
import type { RecordingSummary } from '../../domain/recording-summary';
import { localDay } from './activity-calendar';

/** Local days of morning readings sent with the evidence: the HRV baseline. */
export const MORNING_EVIDENCE_DAYS = 60;

/** Recording coverage follows the athlete's declaration; wellness is entered only here. */
export type ReadCoachingAdaptationEvidence = (
	from: number,
	through: number
) => Promise<Result<CoachingAdaptationEvidenceDto>>;

/**
 * Project real, dated recordings in an inclusive time window for Coaching. Preserve
 * unknown measurements; neither an undated activity nor a simulation proves adherence.
 */
export type AthleteInputSources = Readonly<{
	wellness: WellnessRepository;
	coverage: RecordingCoverageRepository;
	/** Overnight HRV and resting HR; absent in older wiring. */
	morning?: MorningReadingRepository;
}>;

/**
 * The public query behind Coaching's AdaptationEvidenceReader ACL: recordings and wellness
 * in an interval, and whether coverage makes the recordings complete.
 */
export const readCoachingAdaptationEvidence =
	(repository: RecordingRepository, inputs?: AthleteInputSources): ReadCoachingAdaptationEvidence =>
	async (from, through) => {
		if (!Number.isFinite(from) || !Number.isFinite(through) || from > through)
			return err('Adaptation evidence bounds must be finite timestamps in ascending order.');

		try {
			const records = await repository.summaries();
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
			// Without the athlete's declaration local history is not exhaustive. Empty arrays
			// must not authorize a conclusion that all training was missed or that wellness was normal.
			if (!inputs)
				return ok({
					recordings,
					wellness: [],
					recordingsComplete: false,
					wellnessComplete: false,
					localDay: localDay(through)
				});
			const coverage = await inputs.coverage.get();
			if (!coverage.ok) return coverage;
			const since = coverage.value?.since ?? null;
			// Check-ins exist only in this app, so a successful read accounts for all of them.
			const wellness = (await inputs.wellness.list())
				.filter((checkIn) => checkIn.at >= from && checkIn.at <= through)
				.sort((a, b) => a.at - b.at)
				.map(({ at, sleep, fatigue, stress, soreness }) => ({
					at,
					day: localDay(at),
					sleep,
					fatigue,
					stress,
					soreness
				}));
			const morningDay = localDay(through);
			const morning = inputs.morning
				? await morningEvidence(inputs.morning, morningDay)
				: undefined;
			return ok({
				recordings,
				wellness,
				recordingsComplete: since !== null && since <= from,
				recordingsCompleteFrom: since,
				wellnessComplete: true,
				localDay: morningDay,
				...(morning && { morning, morningDay })
			});
		} catch (error) {
			return err(`Cannot read adaptation evidence from Analysis: ${describeError(error)}`);
		}
	};

/** The readings of the 60 local days ending at `day`, oldest first. */
async function morningEvidence(repository: MorningReadingRepository, day: string) {
	const start = new Date(`${day}T00:00:00Z`);
	start.setUTCDate(start.getUTCDate() - (MORNING_EVIDENCE_DAYS - 1));
	const first = start.toISOString().slice(0, 10);
	return (await repository.list())
		.filter((reading) => reading.id >= first && reading.id <= day)
		.sort((a, b) => a.id.localeCompare(b.id))
		.map(({ id, hrv, restingHr }) => ({ day: id, hrv, restingHr }));
}

/** Allow sparse legacy rows but block invalid magnitudes before they affect a plan decision. */
function validMeasurements(recording: RecordingSummary) {
	return [
		recording.durationMinutes,
		recording.tss,
		recording.zoneMinutesTotal,
		recording.z1z2Minutes,
		recording.z4plusMinutes,
		recording.z5plusMinutes,
		recording.sessionRpe
	].every(
		(value) => value === undefined || value === null || (Number.isFinite(value) && value >= 0)
	);
}

/** Retain the storage failure's explanation even for non-Error rejections. */
function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
