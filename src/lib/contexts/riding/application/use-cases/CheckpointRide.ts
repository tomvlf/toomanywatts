// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a copy of a running ride every minute, so a crash never costs more than about a minute.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { Observation } from '../../../analysis/application/dto';
import type { TrackPoint } from '../../../outdoor/application/dto';
import type { RideCheckpoint, RideCheckpointStore } from '../../domain/ports';

/** A tab the system kills loses at most about this much of the ride. */
export const CHECKPOINT_INTERVAL_MS = 60_000;

/** The facts about the ride that every copy repeats. */
type Header = Pick<RideCheckpoint, 'session' | 'started' | 'simulated' | 'thresholds'>;
/** The recorder's growing buffers, read but never changed here. */
type Buffers = Readonly<{ samples: readonly Observation[]; points: readonly TrackPoint[] }>;

/**
 * The recovery copy of one recording ride: the cockpit ticks it, flushes it when the page is
 * hidden and forgets it after a save or discard.
 */
export type RideCheckpointer = Readonly<{
	/** Call on every recorder tick; writes only once the interval has passed. */
	tick(): void;
	/** Write what is new now, for example when the page is hidden. */
	flush(): Promise<Result<void>>;
	/** Drop the ride's slices after any pending write; nothing is written afterwards. */
	forget(): Promise<Result<void>>;
}>;

/**
 * Keep a recovery copy of a ride that is still recording. Each write holds only the seconds
 * and GPS points recorded since the previous one, so the work per write stays small however
 * long the ride runs. Writes run one at a time and off the 1 Hz path; a refused write keeps
 * its seconds for the next try and is reported once until a write succeeds again.
 */
export function CheckpointRide(
	store: RideCheckpointStore<Observation, TrackPoint>,
	clock: ClockPort,
	header: Header,
	buffers: Buffers,
	report: (message: string) => void,
	interval = CHECKPOINT_INTERVAL_MS
): RideCheckpointer {
	const sessionId = header.session.id;
	let seq = 0;
	let samplesWritten = 0;
	let pointsWritten = 0;
	let last = clock.now();
	let forgotten = false;
	let failing = false;
	let writing = false;
	let queue: Promise<unknown> = Promise.resolve();

	/** Run storage work in order; a broken promise never stops the queue. */
	function enqueue(task: () => Promise<Result<void>>): Promise<Result<void>> {
		const next = queue.then(task).catch((cause: unknown) => err(String(cause)));
		queue = next;
		return next;
	}

	/** Stores the seconds that were not stored yet. */
	async function write(): Promise<Result<void>> {
		if (forgotten) return ok(undefined);
		const samples = buffers.samples.slice(samplesWritten);
		const points = buffers.points.slice(pointsWritten);
		if (!samples.length && !points.length) return ok(undefined);
		writing = true;
		try {
			const result = await store.append({
				id: `${sessionId}/${String(seq).padStart(6, '0')}`,
				sessionId,
				seq,
				savedAt: clock.now(),
				...header,
				samples,
				points
			});
			if (result.ok) {
				seq++;
				samplesWritten += samples.length;
				pointsWritten += points.length;
				failing = false;
			} else if (!failing) {
				failing = true;
				report(`Cannot keep a recovery copy of this ride: ${result.error}`);
			}
			return result;
		} finally {
			writing = false;
		}
	}

	return {
		/** Called every second; stores only once per interval. */
		tick() {
			if (forgotten || writing || clock.now() - last < interval) return;
			last = clock.now();
			void enqueue(write);
		},
		/** Stores now, for example when the app goes to the background. */
		flush() {
			last = clock.now();
			return enqueue(write);
		},
		/** Removes the safety copy and stops storing. */
		forget() {
			forgotten = true;
			return enqueue(() => store.forget(sessionId));
		}
	};
}
