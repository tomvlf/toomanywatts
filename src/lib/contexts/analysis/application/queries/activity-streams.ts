// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers questions about the second-by-second measurements of one activity.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	ActivityStreamsInput,
	ActivityStreamsPort,
	RecordingSamplesReader,
	TimeSpan
} from '../../domain/ports';
import type { BestSpan } from '../../domain/activity-streams/efforts';
import type { HeartBounds } from '../../domain/activity-streams/heart-zones';
import type { Land, LandPoint } from '../../domain/activity-streams/land';
import type { LapStats } from '../../domain/activity-streams/laps';
import {
	splitLength,
	TIMELINE_BUDGET,
	type Split,
	type Timeline
} from '../../domain/activity-streams/timeline';

export type { TimeSpan } from '../../domain/ports';
export type { BestSpan } from '../../domain/activity-streams/efforts';
export {
	LAND_POINTS,
	LAND_SPAN,
	type Land,
	type LandBand,
	type LandPoint
} from '../../domain/activity-streams/land';
export type { LapStats } from '../../domain/activity-streams/laps';
export type {
	RangeSummary,
	Split,
	Timeline,
	TimelineChannel
} from '../../domain/activity-streams/timeline';
import type { RangeSummary } from '../../domain/activity-streams/timeline';
export type { MeasuredSummary } from '../../domain/activity-streams/measured';
import type { MeasuredSummary } from '../../domain/activity-streams/measured';
export type {
	Distribution,
	DistributionBin,
	PowerHrPoint
} from '../../domain/activity-streams/distribution';
import { SCATTER_BUDGET, type Distribution } from '../../domain/activity-streams/distribution';

/** The prescription a ride followed, aligned to its samples by index (from Riding's DTO). */
export type WorkoutAlignment = Readonly<{
	/** The power that was asked at each second, in watts; null when none was. */
	targetWatts: readonly (number | null)[];
	/** The step of the workout at each second; null outside a step. */
	steps?: readonly (number | null)[];
}>;

/** One activity's samples, opened once for its page; every computation runs on the port. */
export type ActivityStreams = Readonly<{
	/** Recorded seconds. */
	seconds: number;
	/**
	 * Measured stats per lap, laps given by step index in ride order. A ride saved before
	 * per-sample steps were kept cannot match laps to seconds: every lap is null then.
	 */
	laps(lapSteps: readonly number[]): Promise<Result<(LapStats | null)[]>>;
	/** The activity averaged into at most `budget` buckets (about one per chart pixel). */
	timeline(budget?: number): Promise<Result<Timeline>>;
	/** Fixed windows of the session clock, at most 40 rows, with their length in seconds. */
	splits(): Promise<Result<{ length: number; rows: Split[] }>>;
	/** Averages, peaks, NP, IF and seven power zones of `ftp` (the one the analysis used). */
	measured(ftp: number | null): Promise<Result<MeasuredSummary>>;
	/** Averages and NP of each span, in the order asked. */
	ranges(spans: readonly TimeSpan[]): Promise<Result<RangeSummary[]>>;
	/** Where the best average power of each duration happened. */
	bests(durations: readonly number[]): Promise<Result<BestSpan[]>>;
	/** Seconds in each heart rate zone; null without a heart rate reading. */
	heartZones(zones: readonly HeartBounds[]): Promise<Result<number[] | null>>;
	/** The contour land around the route; null without measured altitudes. */
	land(points: readonly LandPoint[]): Promise<Result<Land | null>>;
	/** Time in power bins and heart rate against power; null without power readings. */
	distribution(): Promise<Result<Distribution | null>>;
}>;

/**
 * Read one recording's samples for its detail page. Null when it has no stored samples
 * (a summary-only import), which the page states instead of drawing empty charts.
 */
export const openActivityStreams =
	(samples: RecordingSamplesReader, port: ActivityStreamsPort) =>
	async (id: ID, workout?: WorkoutAlignment): Promise<Result<ActivityStreams | null>> => {
		let stored;
		try {
			stored = await samples.get(id);
		} catch (error) {
			return err(`Cannot read the activity's samples: ${String(error)}`);
		}
		if (!stored.ok) return stored;
		if (!stored.value?.length) return ok(null);
		const input: ActivityStreamsInput = {
			id,
			samples: stored.value,
			...(workout && { targets: workout.targetWatts }),
			...(workout?.steps && { steps: workout.steps })
		};
		return ok({
			seconds: input.samples.length,
			laps: async (lapSteps) =>
				input.steps ? port.laps(input, lapSteps) : ok(lapSteps.map(() => null)),
			timeline: (budget = TIMELINE_BUDGET) => port.timeline(input, budget),
			splits: async () => {
				const first = input.samples[0].at;
				const last = input.samples[input.samples.length - 1].at;
				const length = splitLength((last - first) / 1000 + 1);
				const rows = await port.splits(input, length);
				return rows.ok ? ok({ length, rows: rows.value }) : rows;
			},
			measured: (ftp) => port.measured(input, ftp),
			ranges: (spans) => port.ranges(input, spans),
			bests: (durations) => port.bests(input, durations),
			heartZones: (zones) => port.heartZones(input, zones),
			land: (points) => port.land(input, points),
			distribution: () => port.distribution(input, SCATTER_BUDGET)
		});
	};
