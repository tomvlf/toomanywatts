// SPDX-License-Identifier: Apache-2.0
/**
 * @file Collects positions during a ride.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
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
	/** Smooths and measures the positions. */
	processor: TrackProcessor;
	/** The sport, which decides what counts as standing still. */
	sport: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** How many positions go together. */
	batchSize?: number;
}): TrackRecorder => {
	const cap = deps.batchSize ?? RECORD_BATCH_FIXES;
	const pending: GeoFix[] = [];
	const closed: TrackSegment[] = [];
	let current: TrackPoint[] = [];
	let fixes = 0;
	let dropped = 0;
	let buffering = true;
	/** Set by a pause: the next fixes begin a new line, however soon they come. */
	let restart = false;
	let paused = false;
	let position: GeoFix | null = null;
	let rollup: SegmentRollup = { distance: 0, elevationGain: 0, movingTime: 0 };

	/** Hands over the points gathered so far; null when there are none. */
	async function flush(): Promise<Result<TrackBatch | null>> {
		if (!pending.length) return ok(null);
		// Take the batch out synchronously so later fixes cannot join it mid-flight.
		const batch = pending.splice(0);
		const afterPause = restart;
		restart = false;
		const processed = await deps.processor.process({
			sport: deps.sport,
			...(deps.registry && { registry: deps.registry }),
			fixes: batch,
			...(afterPause && { restart: true })
		});
		if (!processed.ok) {
			if (deps.processor.failed?.()) {
				// A transport failure poisons the processor for the rest of the session:
				// stop buffering rather than retrying a doomed buffer on every new fix.
				dropped += batch.length + pending.length;
				pending.length = 0;
				buffering = false;
				return processed;
			}
			// A data-level failure (an invalid fix) can never succeed on retry: drop the
			// batch and count the loss instead of re-buffering it forever.
			dropped += batch.length;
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
		/** Takes in one GPS point. */
		async record(fix) {
			fixes += 1;
			position = fix;
			if (!buffering) {
				dropped += 1;
				return ok(null);
			}
			pending.push(fix);
			return pending.length >= cap ? flush() : ok(null);
		},
		flush,
		/** Ends this piece of the track, for example at a pause. */
		closeSegment() {
			restart = true;
			if (!current.length) return;
			closed.push({ points: current });
			current = [];
		},
		/** The pieces of the track so far. */
		segments() {
			return current.length ? [...closed, { points: current }] : [...closed];
		},
		/** All points of the track so far. */
		points() {
			return current;
		},
		/** What the ride screen shows: place, distance and state. */
		live(): LiveTrack {
			return { fixes, dropped, paused, position, rollup };
		}
	};
};
