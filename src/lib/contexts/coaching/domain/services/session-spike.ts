// SPDX-License-Identifier: Apache-2.0

/**
 * Per-sport session spike limits: at most this much longer than the reference session.
 * Running has direct evidence [Frandsen 2025]. Other sports default to the same 1.1
 * conservative limit since evidence for higher limits is lacking.
 */
export const SESSION_SPIKE_LIMITS: Readonly<Record<string, number>> = {
	run: 1.1, // Direct evidence: 10% longer associated with overuse injuries
	default: 1.1 // Conservative default for all other sports (same as running)
};

/** Get the session spike limit for a sport, falling back to the conservative default. */
export function sessionSpikeLimit(sport: string): number {
	return SESSION_SPIKE_LIMITS[sport] ?? SESSION_SPIKE_LIMITS.default!;
}

/** Explain the per-session cap honestly: minutes proxy distance, and the evidence is from running. */
export function sessionSpikeReason(sport: string, reference: number, measured: boolean): string {
	const limit = sessionSpikeLimit(sport);
	const totalPct = Math.round(limit * 100);
	const source = measured
		? `the longest ${sport === 'run' ? 'run' : 'session in this sport'} of the prior 30 days or a planned session (${reference} min)`
		: `a ${reference}-minute planning reference, because no recent session duration is measured`;
	const evidence =
		sport === 'run'
			? 'In runners, single sessions more than 10% longer than the 30-day longest run were associated with more overuse injuries (Frandsen et al. 2025); minutes stand in for distance'
			: 'No direct evidence for this sport; applies the running finding as a conservative heuristic based on [Frandsen 2025]';
	return `Session duration is at most ${totalPct}% of ${source}. ${evidence}. A guardrail, not an injury prediction.`;
}
