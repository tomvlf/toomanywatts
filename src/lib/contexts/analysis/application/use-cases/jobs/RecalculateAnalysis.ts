// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out all results again from the saved activities.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { HeatmapOverviewRepository } from '../../../domain/ports';
import type { AnalysisKind } from '../../../domain/jobs';
import type { AnalysisQueue } from './RunAnalysisQueue';

/** What the athlete chose to recalculate; every result is derived from stored activities. */
export type RecalculationChoice = Readonly<{
	/** The estimated FTP history, rebuilt from every analyzed ride; typed FTPs stay. */
	ftp: boolean;
	/** Load, zones, power and pace curves and best efforts of every recording. */
	performance: boolean;
	/** Climbs of every track, in track start order. */
	terrain: boolean;
	/** Named catalog matches rebuilt for every saved track. */
	named?: boolean;
	/** The stored heatmaps, rebuilt from the tracks. */
	heatmap: boolean;
}>;

/** Jobs queued per kind, and whether the heatmap cache was dropped. */
export type RecalculationOutcome = Readonly<{
	/** Estimated FTP entries written or removed. */
	ftpChanged: number;
	/** How many activities are worked out again. */
	performance: number;
	/** How many tracks are searched for climbs again. */
	terrain: number;
	/** How many tracks are compared with the known climbs again. */
	named: number;
	/** Whether the heatmaps are made again. */
	heatmap: boolean;
}>;

/**
 * Recalculate derived analysis on request. The estimated FTP history is rebuilt first,
 * so load recalculated next uses it. Performance and terrain jobs simply run again;
 * climbs are replaced per track as each job runs. The heatmaps are dropped; whoever supplies
 * `heatmap` has them rebuilt. Recorded activities and tracks are never touched.
 */
export function RecalculateAnalysis(deps: {
	/** The list of background work. */
	queue: Pick<AnalysisQueue, 'requeueAll'>;
	/** Where the heatmaps are kept. */
	heatmap: Pick<HeatmapOverviewRepository, 'clear'>;
	/** Rebuild the estimated FTP history; returns how many entries changed. */
	estimateFtp: () => Promise<Result<number>>;
}) {
	return async (choice: RecalculationChoice): Promise<Result<RecalculationOutcome>> => {
		if (!choice.ftp && !choice.performance && !choice.terrain && !choice.named && !choice.heatmap)
			return err('Choose at least one thing to recalculate.');
		// FTP first: a changed estimate rescores its rides, and load then uses it.
		let ftpChanged = 0;
		if (choice.ftp) {
			const estimated = await deps.estimateFtp();
			if (!estimated.ok) return estimated;
			ftpChanged = estimated.value;
		}
		let counts: Record<AnalysisKind, number> = { performance: 0, terrain: 0, named: 0 };
		const kinds: AnalysisKind[] = [];
		if (choice.performance) kinds.push('performance');
		if (choice.terrain) kinds.push('terrain');
		if (choice.named) kinds.push('named');
		if (kinds.length) {
			// One requeue keeps the run order: recordings first, then tracks in start order.
			const requeued = await deps.queue.requeueAll(kinds);
			if (!requeued.ok) return requeued;
			counts = requeued.value;
		}
		if (choice.heatmap) {
			const cleared = await deps.heatmap.clear();
			if (!cleared.ok) return cleared;
		}
		return ok({ ftpChanged, ...counts, heatmap: choice.heatmap });
	};
}
