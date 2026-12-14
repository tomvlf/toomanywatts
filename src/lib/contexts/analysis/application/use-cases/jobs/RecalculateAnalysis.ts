// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { HeatmapRepository, SegmentRepository } from '../../../domain/ports';
import type { AnalysisKind } from '../../../domain/jobs';
import type { AnalysisQueue } from './RunAnalysisQueue';

/** What the athlete chose to recalculate; every result is derived from stored activities. */
export type RecalculationChoice = Readonly<{
	/** Load, zones, power and pace curves and best efforts of every recording. */
	performance: boolean;
	/** Climbs of every track, and the segment ledger rebuilt in track start order. */
	terrain: boolean;
	/** The cached heatmap cells, rebuilt the next time the heatmap is opened. */
	heatmap: boolean;
}>;

/** Jobs queued per kind, and whether the heatmap cache was dropped. */
export type RecalculationOutcome = Readonly<{
	performance: number;
	terrain: number;
	heatmap: boolean;
}>;

/**
 * Recalculate derived analysis on request. Performance jobs simply run again. Terrain
 * first clears the segment ledger, while the queue waits, so every track registers and
 * matches its segments again in start order rather than against stale entries; climbs
 * are replaced per track as each job runs. The heatmap cache is dropped and rebuilt on
 * the next visit. Recorded activities and tracks are never touched.
 */
export function RecalculateAnalysis(deps: {
	queue: Pick<AnalysisQueue, 'requeueAll'>;
	segments: Pick<SegmentRepository, 'clear'>;
	heatmap: Pick<HeatmapRepository, 'clear'>;
}) {
	return async (choice: RecalculationChoice): Promise<Result<RecalculationOutcome>> => {
		if (!choice.performance && !choice.terrain && !choice.heatmap)
			return err('Choose at least one thing to recalculate.');
		let counts: Record<AnalysisKind, number> = { performance: 0, terrain: 0 };
		const kinds: AnalysisKind[] = [];
		if (choice.performance) kinds.push('performance');
		if (choice.terrain) kinds.push('terrain');
		if (kinds.length) {
			// One requeue keeps the run order: recordings first, then tracks in start order.
			const requeued = await deps.queue.requeueAll(
				kinds,
				choice.terrain ? () => deps.segments.clear() : undefined
			);
			if (!requeued.ok) return requeued;
			counts = requeued.value;
		}
		if (choice.heatmap) {
			const cleared = await deps.heatmap.clear();
			if (!cleared.ok) return cleared;
		}
		return ok({ ...counts, heatmap: choice.heatmap });
	};
}
