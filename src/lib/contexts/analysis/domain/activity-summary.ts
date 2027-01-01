// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adds up what an activity measured: distance, time, metres climbed and averages.
 */

import { swumTotals, type SwimDetails } from '$lib/shared-kernel/swim';
import type { Observation } from './model';

/**
 * What one activity measured overall, stored by the background analysis so the activity
 * list never reads samples. Every value is null when nothing measured it; nothing is
 * filled in. Distance, moving time and ascent come from the GPS track when there is one.
 */
export type ActivitySummary = Readonly<{
	/** Distance, in metres. */
	distanceM: number | null;
	/** Seconds in motion. */
	movingSeconds: number | null;
	/** GPS altitude gain, or the trainer's simulated climb from grade without a track. */
	elevationGainM: number | null;
	/** Distance over moving time. */
	avgSpeedKmh: number | null;
	/** Average heart rate. */
	avgHr: number | null;
	/** Time-weighted over every second with a power reading, zeros included. */
	avgPower: number | null;
	/** Mechanical work, kJ. */
	workKj: number | null;
	/** Where distance, moving time and ascent came from. */
	source: 'track' | 'samples' | 'typed';
}>;

/**
 * How long the athlete trained, in minutes: the time spent moving, or the whole duration when
 * no movement was measured. An imported file's duration runs from start to finish, so a stop
 * for coffee would count as training. Null when neither is known.
 */
export const trainedMinutes = (
	record: Readonly<{
		/** The stored totals; only the time in motion is used here. */
		summary?: Pick<ActivitySummary, 'movingSeconds'> | null;
		/** The whole duration, in minutes. */
		durationMinutes?: number | null;
	}>
): number | null =>
	record.summary?.movingSeconds
		? record.summary.movingSeconds / 60
		: (record.durationMinutes ?? null);

/** Measured totals of a GPS track, from the outdoor track totals query. */
export type TrackTotalsInput = Readonly<{
	/** Metres. */
	distance: number;
	/** Metres; only meaningful when `hasElevation`. */
	elevationGain: number;
	/** Milliseconds. */
	movingTime: number;
	/** Whether the track has usable heights. */
	hasElevation: boolean;
}>;

/** A gap longer than this between readings is a pause or dropout, never bridged. */
export const MAX_SAMPLE_GAP_MS = 5000;
/** Below this speed (m/s, 1.8 km/h) a second is standing still, except in a sport that is slower. */
export const MOVING_SPEED_MPS = 0.5;

/** Rounds a number to a number of decimals. */
const round = (value: number, digits: number) => {
	const scale = 10 ** digits;
	return Math.round(value * scale) / scale;
};

/**
 * Summarize samples. Each reading covers the time since the previous one, capped at one
 * second for the first reading and dropped across gaps over `MAX_SAMPLE_GAP_MS`, so a
 * sparse recording is not under-counted and a dropout adds nothing. `movingFrom` is the speed
 * in metres per second from which the athlete counts as moving.
 */
export function sampleSummary(
	samples: readonly Observation[],
	movingFrom = MOVING_SPEED_MPS
): ActivitySummary {
	let distance = 0;
	let speedSeconds = 0;
	let moving = 0;
	let climb = 0;
	let gradeSeconds = 0;
	let hrSum = 0;
	let hrSeconds = 0;
	let joules = 0;
	let powerSeconds = 0;
	let previous: number | null = null;
	for (const sample of samples) {
		const gap: number = previous === null ? 1000 : sample.at - previous;
		previous = sample.at;
		if (gap <= 0 || gap > MAX_SAMPLE_GAP_MS) continue;
		const seconds = gap / 1000;
		if (sample.speedMps !== null) {
			speedSeconds += seconds;
			const metres = sample.speedMps * seconds;
			distance += metres;
			if (sample.speedMps >= movingFrom) moving += seconds;
			if (sample.grade !== null) {
				gradeSeconds += seconds;
				if (sample.grade > 0) climb += sample.grade * metres;
			}
		}
		if (sample.hr !== null) {
			hrSum += sample.hr * seconds;
			hrSeconds += seconds;
		}
		if (sample.power !== null) {
			joules += sample.power * seconds;
			powerSeconds += seconds;
		}
	}
	const hasSpeed = speedSeconds > 0;
	return {
		distanceM: hasSpeed ? round(distance, 1) : null,
		movingSeconds: hasSpeed ? Math.round(moving) : null,
		elevationGainM: gradeSeconds > 0 ? Math.round(climb) : null,
		avgSpeedKmh: hasSpeed && moving > 0 ? round((distance / moving) * 3.6, 2) : null,
		avgHr: hrSeconds > 0 ? Math.round(hrSum / hrSeconds) : null,
		avgPower: powerSeconds > 0 ? Math.round(joules / powerSeconds) : null,
		workKj: powerSeconds > 0 ? Math.round(joules / 1000) : null,
		source: 'samples'
	};
}

/**
 * The summary of a swim. The lengths the watch counted give the distance, the time without rests
 * and the speed; without lengths they come from the samples. A swim climbs nothing.
 */
export function swimSummary(
	samples: readonly Observation[],
	swim: SwimDetails | undefined,
	movingFrom: number
): ActivitySummary {
	const measured = sampleSummary(samples, movingFrom);
	const swum = swim ? swumTotals(swim.lengths) : null;
	return {
		...measured,
		distanceM: swim?.distanceM ?? measured.distanceM,
		movingSeconds: swum ? Math.round(swum.seconds) : measured.movingSeconds,
		avgSpeedKmh: swum ? round((swum.metres / swum.seconds) * 3.6, 2) : measured.avgSpeedKmh,
		elevationGainM: null
	};
}

/**
 * Prefer the GPS track for distance, moving time and ascent when it covered any distance;
 * the sensor averages always come from the samples. Without samples, the track alone.
 */
export function withTrack(
	summary: ActivitySummary | null,
	track: TrackTotalsInput | null
): ActivitySummary | null {
	if (!track || track.distance <= 0) return summary;
	const movingSeconds = Math.round(track.movingTime / 1000);
	return {
		avgHr: summary?.avgHr ?? null,
		avgPower: summary?.avgPower ?? null,
		workKj: summary?.workKj ?? null,
		distanceM: round(track.distance, 1),
		movingSeconds: movingSeconds > 0 ? movingSeconds : null,
		elevationGainM: track.hasElevation ? Math.round(track.elevationGain) : null,
		avgSpeedKmh: movingSeconds > 0 ? round((track.distance / movingSeconds) * 3.6, 2) : null,
		source: 'track'
	};
}
