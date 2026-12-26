// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the facts it needs to check a plan.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { ReadCoachingAdaptationEvidence } from '$lib/contexts/analysis/application/queries/coaching-adaptation';
import type { AdaptationEvidenceReader } from '../../domain/ports';

/** Adapt the public Analysis query to the coach's guardrail inputs without reading its repository. */
export const analysisAdaptationEvidenceReader = (
	readEvidence: ReadCoachingAdaptationEvidence
): AdaptationEvidenceReader => ({
	/** Forward inclusive time bounds and preserve incomplete coverage; a query error is not empty history. */
	async get(from, through) {
		const result = await readEvidence(from, through);
		if (!result.ok) return err(`Analysis could not read adaptation evidence: ${result.error}`);
		return ok(result.value);
	}
});
