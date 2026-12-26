// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides when the heatmaps are refreshed.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { HeatmapRefresh } from './RefreshHeatmaps';
import '../../../domain/events';

/** Why a heatmap refresh waits: it never competes with a ride or an import. */
export type HeatmapPauseReason = 'ride' | 'import';

/** When the background heatmap refresh runs; composition asks, and pauses it around rides. */
export type HeatmapRefreshScheduler = Readonly<{
	/** Refresh now, after the one running (once, however often asked), or after every pause. */
	request(): void;
	/** Hold every refresh for this reason. */
	pause(reason: HeatmapPauseReason): void;
	/** Lift one pause; a refresh asked for meanwhile runs once every pause is lifted. */
	resume(reason: HeatmapPauseReason): void;
	/** Settles when the refresh running now does, so a page read waits instead of building too. */
	settled(): Promise<void>;
}>;

/**
 * Run `refresh` one at a time and never while paused. A built index is announced with
 * `HeatmapRefreshed`; a failure is reported and the next request tries again.
 */
export function ScheduleHeatmapRefresh(deps: {
	/** Does the refresh. */
	refresh: () => Promise<Result<HeatmapRefresh>>;
	/** Announces what happened. */
	bus: EventBus;
	/** Tells what went wrong. */
	report: (message: string) => void;
}): HeatmapRefreshScheduler {
	let running: Promise<void> | null = null;
	let again = false;
	const pauses = new Set<HeatmapPauseReason>();
	let waiting = false;
	/** Notes why the heatmap could not be prepared. */
	const fail = (reason: string) => deps.report(`Cannot prepare the heatmap: ${reason}`);
	/** Asks for a new heatmap; waits while paused, and never runs two at once. */
	const request = (): void => {
		if (pauses.size) {
			waiting = true;
			return;
		}
		if (running) {
			again = true;
			return;
		}
		running = deps
			.refresh()
			.then((refreshed) => {
				if (!refreshed.ok) fail(refreshed.error);
				else if (refreshed.value.built)
					deps.bus.emit('HeatmapRefreshed', { built: refreshed.value.built });
			})
			.catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)))
			.finally(() => {
				running = null;
				if (again) {
					again = false;
					request();
				}
			});
	};
	return {
		request,
		/** Holds the refresh for a reason, such as a tap that is being answered. */
		pause(reason) {
			pauses.add(reason);
		},
		/** Lifts one reason; a request that waited then starts. */
		resume(reason) {
			pauses.delete(reason);
			if (!pauses.size && waiting) {
				waiting = false;
				request();
			}
		},
		/** Waits until the refresh in progress is done. */
		async settled() {
			await running;
		}
	};
}
