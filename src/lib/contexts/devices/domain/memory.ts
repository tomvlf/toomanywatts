// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins that keep everything in memory, for tests only.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { SavedDevice } from './model';
import type { DetectedDevice, DeviceClock, DeviceDetector, DeviceRegistry } from './ports';

/** Give promise-based connect handlers a bounded number of microtask turns to schedule retries. */
const flush = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** A detector that answers as scripted, for use-case tests without a browser picker. */
export const memoryDetector = (
	answer: Result<DetectedDevice>
): DeviceDetector & { picks: number } => {
	const detector = {
		picks: 0,
		/** Answers as if the athlete had chosen a device. */
		async pick() {
			detector.picks++;
			return answer;
		}
	};
	return detector;
};

/**
 * Drive retries and scripted samples without wall-clock delays. Call advance(ms) with a
 * nonnegative interval and await it before checking the resulting session state.
 */
export function manualClock(start = 0): DeviceClock & { advance(ms: number): Promise<void> } {
	let time = start;
	let timers: { at: number; run: () => void }[] = [];
	return {
		/** Return the simulated time in ms, including the current timer deadline during advance. */
		now: () => time,
		/** Enqueue a one-shot timer; cancellation removes only this registration. */
		after(ms, run) {
			const timer = { at: time + ms, run };
			timers.push(timer);
			return () => {
				timers = timers.filter((item) => item !== timer);
			};
		},
		/** Run due callbacks in deadline order, including timers they schedule within this step. */
		async advance(ms) {
			const end = time + ms;
			for (;;) {
				const next = timers.filter((item) => item.at <= end).sort((a, b) => a.at - b.at)[0];
				if (!next) break;
				timers = timers.filter((item) => item !== next);
				time = next.at;
				next.run();
				await flush();
			}
			time = end;
			await flush();
		}
	};
}

/** Provide isolated saved-device history for use-case tests without opening IndexedDB. */
export function memoryRegistry(initial: readonly SavedDevice[] = []): DeviceRegistry {
	let items = [...initial];
	return {
		/** Copy the array so callers can reorder results without reordering the registry. */
		async list() {
			return [...items];
		},
		/** Replace by ID even if the same hardware was reached through another protocol. */
		async save(device) {
			items = [...items.filter((item) => item.id !== device.id), device];
		},
		/** Match a store deletion: an already absent ID is a no-op. */
		async forget(id) {
			items = items.filter((item) => item.id !== id);
		}
	};
}
