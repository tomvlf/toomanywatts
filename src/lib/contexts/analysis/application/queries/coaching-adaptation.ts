import type { Result } from '$lib/shared-kernel/types';
import type { CoachingAdaptationEvidenceDto } from '../dto';

/** Returns the complete known adaptation evidence within inclusive UTC millisecond bounds. */
export type ReadCoachingAdaptationEvidence = (
	from: number,
	through: number
) => Promise<Result<CoachingAdaptationEvidenceDto>>;
