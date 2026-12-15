// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import { append } from '$lib/shared-kernel/arrays';
import type { SportId, SportRegistry } from '$lib/shared-kernel/sports';
import type { GeoFix, TrackPoint, TrackSegment } from '../../domain/model';
import type { SegmentRollup } from '../../domain/services/rollup';
import type { TrackBatch } from '../../domain/tracking';
import type { TrackProcessor } from '../../domain/ports';
import type { LiveTrack, TrackRecorder } from '../dto';

/** Fixes are buffered and processed in batches to keep IndexedDB and the worker calm. */
export const RECORD_BATCH_FIXES = 5;

/**
 * Buffered fix intake for one outdoor session. Raw fixes wait in a small buffer; the
 * processor enriches a batch as soon as the cap is reached, processed points join the
 * open segment, and a marked teleport split closes it. Nothing is persisted here.
 */
export const RecordTrackPoint = (deps: {
	processor: TrackProcessor;
	sport: SportId;
	registry?: SportRegistry;
	batchSize?: number;
}): TrackRecorder => {
	const cap = deps.batchSize ?? RECORD_BATCH_FIXES;
	const pending: GeoFix[] = [];
	const closed: TrackSegment[] = [];
	let current: TrackPoint[] = [];
	let fixes = 0;
	let paused = false;
	let position: GeoFix | null = null;
	let rollup: SegmentRollup = { distance: 0, elevationGain: 0, movingTime: 0 };

	async function flush(): Promise<Result<TrackBatch | null>> {
		if (!pending.length) return ok(null);
		// Take the batch out synchronously so later fixes cannot join it mid-flight.
		const batch = pending.splice(0);
		const processed = await deps.processor.process({
			sport: deps.sport,
			...(deps.registry && { registry: deps.registry }),
			fixes: batch
		});
		if (!processed.ok) {
			// Keep the failed batch buffered so a recovered processor can retry it, ahead of
			// the fixes that arrived meanwhile.
			const arrived = pending.splice(0);
			append(append(pending, batch), arrived);
			return processed;
		}
		for (const point of processed.value.points) {
			// A teleport split ends the open segment; the following points open a new one.
			if (point.split && current.length) {
				closed.push({ points: current });
				current = [];
			}
			current.push(point);
		}
		rollup = processed.value.rollup;
		paused = current.at(-1)?.paused ?? paused;
		return ok(processed.value);
	}

	return {
		async record(fix) {
			pending.push(fix);
			fixes += 1;
			position = fix;
			return pending.length >= cap ? flush() : ok(null);
		},
		flush,
		closeSegment() {
			if (!current.length) return;
			closed.push({ points: current });
			current = [];
		},
		segments() {
			return current.length ? [...closed, { points: current }] : [...closed];
		},
		points() {
			return current;
		},
		live(): LiveTrack {
			return { fixes, paused, position, rollup };
		}
	};
};
