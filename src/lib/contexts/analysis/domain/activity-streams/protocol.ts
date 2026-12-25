// SPDX-License-Identifier: Apache-2.0
import { everySecond } from '$lib/shared-kernel/load-math';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { lapStats } from './laps';
import { rangeSummary, splits, timeline } from './timeline';
import { measuredSummary } from './measured';
import { distribution } from './distribution';
import { bestSpans } from './efforts';
import { heartZoneSeconds, type HeartBounds } from './heart-zones';
import { land, type LandPoint } from './land';
import type { ActivityStreamsInput, TimeSpan } from '../ports';

/**
 * Messages to the activity worker. `load` replaces the one activity it holds and gets no
 * reply; every request names the activity it expects, so a worker that restarted (and so
 * holds nothing) answers with an error instead of computing over the wrong samples.
 */
export type ActivityMessage =
	| Readonly<{ type: 'load'; input: ActivityStreamsInput }>
	| Readonly<{ type: 'laps'; id: ID; lapSteps: readonly number[] }>
	| Readonly<{ type: 'timeline'; id: ID; budget: number }>
	| Readonly<{ type: 'splits'; id: ID; length: number }>
	| Readonly<{ type: 'measured'; id: ID; ftp: number | null }>
	| Readonly<{ type: 'ranges'; id: ID; spans: readonly TimeSpan[] }>
	| Readonly<{ type: 'bests'; id: ID; durations: readonly number[] }>
	| Readonly<{ type: 'heartZones'; id: ID; zones: readonly HeartBounds[] }>
	| Readonly<{ type: 'land'; id: ID; points: readonly LandPoint[] }>
	| Readonly<{ type: 'distribution'; id: ID; budget: number }>;

/** The error a stream request gets before the worker has an activity. */
export const NOT_LOADED = 'The activity is not loaded in the worker.';

/** The worker's state machine, kept pure so it runs the same in tests and in the worker. */
export function activityHandler() {
	let loaded: ActivityStreamsInput | null = null;
	return (message: ActivityMessage): Result<unknown> | undefined => {
		if (message.type === 'load') {
			// Targets and steps pair with the samples by index; only the app's own rides have
			// them, already one per second. Imports get the seconds the stored analysis counted.
			loaded =
				message.input.targets || message.input.steps
					? message.input
					: { ...message.input, samples: everySecond(message.input.samples) };
			return undefined;
		}
		if (!loaded || loaded.id !== message.id) return err(NOT_LOADED);
		try {
			switch (message.type) {
				case 'laps':
					return ok(lapStats(loaded.samples, loaded.steps ?? [], loaded.targets, message.lapSteps));
				case 'timeline':
					return ok(timeline(loaded.samples, loaded.targets, loaded.steps, message.budget));
				case 'splits':
					return ok(splits(loaded.samples, loaded.targets, message.length));
				case 'measured':
					return ok(measuredSummary(loaded.samples, message.ftp));
				case 'ranges': {
					const { samples, targets } = loaded;
					return ok(message.spans.map(({ from, to }) => rangeSummary(samples, targets, from, to)));
				}
				case 'bests':
					return ok(bestSpans(loaded.samples, message.durations));
				case 'heartZones':
					return ok(heartZoneSeconds(loaded.samples, message.zones));
				case 'land':
					return ok(land(message.points));
				case 'distribution':
					return ok(distribution(loaded.samples, message.budget));
			}
		} catch (error) {
			return err(`Cannot compute the ${message.type}: ${String(error)}`);
		}
	};
}
