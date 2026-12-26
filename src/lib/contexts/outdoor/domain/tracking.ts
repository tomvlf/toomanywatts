// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns raw positions into a believable track: jumps are left out, heights are smoothed and
 * standing still is noticed.
 */

import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GeoFix, TrackPoint } from './model';
import { autoPause, type AutoPause } from './services/auto-pause';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { elevationFilter, type ElevationFilter } from './services/elevation';
import type { SegmentRollup } from './services/rollup';

/** GPS fixes to turn into track points for one sport. */
export type TrackRequest = {
	/** The sport, which decides what speed is believable. */
	sport: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** The new positions, oldest first. */
	fixes: readonly GeoFix[];
	/** Set for the first fixes after a pause: never join them to the ones before it. */
	restart?: boolean;
};
/** One processed batch: enriched points plus the current segment's cumulative rollup. */
export type TrackBatch = Readonly<{ points: readonly TrackPoint[]; rollup: SegmentRollup }>;

/** Plausible top speed per sport in m/s; unfamiliar sports get a generous physical limit. */
const GATE_MPS: Record<string, number> = { ride: 22, run: 8 };
/** The highest believable speed, in m/s, for a sport that is not listed. */
const UNKNOWN_SPORT_GATE_MPS = 35;
/**
 * The longest time between two fixes that still counts as one line. A phone that saves power
 * reports a position every few seconds, and a short tunnel hides it; the straight line then
 * comes close to the road. After longer silence the way travelled is unknown.
 */
export const MAX_GAP_MS = 30_000;
/** Horizontal noise in metres assumed per fix when the browser reports no accuracy. */
const NOISE_SIGMA_M = 6;
/** Outlier gate tolerance in sigmas; ordinary GPS scatter must not drop real fixes. */
const GATE_SIGMAS = 4;
/** Consecutive gate violations before the new position counts as a teleport re-acquisition. */
const REACQUIRE_VIOLATIONS = 2;

/**
 * Whether somebody can really have moved this far in this time, allowing for GPS positions being
 * some metres off. `accuracy` is how far off each of the two may be; 6 m when nobody said.
 */
export function believableStep(
	sport: SportId,
	metres: number,
	seconds: number,
	accuracy: readonly [from: number | null, to: number | null] = [null, null]
): boolean {
	const noise =
		GATE_SIGMAS * Math.hypot(accuracy[0] ?? NOISE_SIGMA_M, accuracy[1] ?? NOISE_SIGMA_M);
	return metres <= (GATE_MPS[sport] ?? UNKNOWN_SPORT_GATE_MPS) * seconds + noise;
}

/**
 * Create one accumulator per outdoor session. Batch boundaries preserve the pause timer
 * and elevation baseline; a long gap between fixes breaks both, even within one batch.
 * Fixes implying kinematically impossible travel are GPS outliers: the first is dropped,
 * and a persistent displacement re-anchors the track like a GPS gap, never bridging the
 * jump with fabricated distance.
 */
export function tracker() {
	let previous: GeoFix | undefined;
	// Cumulative metres let us move the grade baseline without summing the path for every fix.
	const elevations: { height: number; distance: number }[] = [];
	let distance = 0;
	let violations = 0;
	let engine: { id: SportId; pause: AutoPause; filter: ElevationFilter } | undefined;
	/** Begin a new line: nothing measured before says anything about what follows. */
	function restart() {
		previous = undefined;
		engine?.pause.reset();
		engine?.filter.reset();
		elevations.length = 0;
		violations = 0;
	}
	/** Enrich chronological fixes before Riding decides which seconds to keep for analysis. */
	return ({ sport, registry, fixes, restart: afterPause }: TrackRequest): Result<TrackPoint[]> => {
		const found = getSport(sport, registry);
		if (!found.ok) return found;
		if (!found.value.outdoorSensors.includes('gps')) return err('This sport does not support GPS.');
		if (!engine || engine.id !== found.value.id) {
			engine = { id: found.value.id, pause: autoPause(found.value), filter: elevationFilter() };
			elevations.length = 0;
		}
		const { pause, filter } = engine;
		if (afterPause) restart();
		const points: TrackPoint[] = [];
		for (const fix of fixes) {
			if (
				![fix.at, fix.lat, fix.lng].every(Number.isFinite) ||
				Math.abs(fix.lat) > 90 ||
				Math.abs(fix.lng) > 180 ||
				(previous && fix.at <= previous.at)
			)
				return err('Invalid or out-of-order GPS fix.');
			if (previous && fix.at - previous.at > MAX_GAP_MS) restart();
			let metres: number | null = null;
			if (previous) {
				metres = haversineMetres(previous, fix);
				const seconds = (fix.at - previous.at) / 1000;
				const accuracy = [previous.accuracy, fix.accuracy] as const;
				if (!believableStep(found.value.id, metres, seconds, accuracy)) {
					violations++;
					if (violations < REACQUIRE_VIOLATIONS) continue;
					// The receiver re-acquired elsewhere: keep the measured position, drop the bridge.
					restart();
					metres = null;
				} else violations = 0;
			}
			// Sensor or GPS speed takes precedence. Derive speed only from a usable pair of fixes.
			const speed =
				fix.speedMps ??
				(previous && metres !== null ? metres / ((fix.at - previous.at) / 1000) : null);
			const paused = pause.decide(fix.at, speed);
			const elevation = filter.smooth(fix.elevation);
			let grade: number | null = null;
			if (paused || elevation === null) elevations.length = 0;
			else {
				distance += metres ?? 0;
				elevations.push({ height: elevation, distance });
				// Bound memory even when stationary. Use 10-30 m of travel to reduce altitude
				// noise; with less evidence report unknown grade, never an assumed flat road.
				while (elevations.length > 60 || distance - elevations[0].distance > 30) elevations.shift();
				const span = distance - elevations[0].distance;
				if (span >= 10) grade = (elevation - elevations[0].height) / span;
			}
			points.push({
				...fix,
				elevation,
				speedMps: speed,
				paused,
				grade,
				...(previous ? {} : { split: true })
			});
			previous = fix;
		}
		return ok(points);
	};
}
