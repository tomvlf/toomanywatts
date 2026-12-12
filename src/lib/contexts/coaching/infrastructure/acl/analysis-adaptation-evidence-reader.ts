import { err, ok } from '$lib/shared-kernel/types';
import type { ReadCoachingAdaptationEvidence } from '$lib/contexts/analysis/application/queries/coaching-adaptation';
import type { AdaptationEvidenceReader } from '../../domain/ports';

export const analysisAdaptationEvidenceReader = (
	readEvidence: ReadCoachingAdaptationEvidence
): AdaptationEvidenceReader => ({
	async get(from, through) {
		const result = await readEvidence(from, through);
		if (!result.ok) return err(`Analysis could not read adaptation evidence: ${result.error}`);
		return ok(result.value);
	}
});
