// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates a runner's threshold pace, the pace that can be held for about an hour, from saved
 * runs. It is only a suggestion; the athlete decides.
 */

import { utcMidnight } from './thresholds';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Effort } from './model';

// Sources and labels of these numbers: docs/coach-evidence.md.

/**
 * Running threshold pace estimated from saved runs, for the athlete to review before
 * anything is saved. Two sources only:
 *
 * - Critical speed: the slope of distance against time over the best 5-, 10- and
 *   20-minute efforts of the last 90 days (two-parameter model; Jones & Vanhatalo,
 *   Sports Med 2017; field version: Galbraith et al., IJSPP 2014). It needs efforts of
 *   clearly different lengths that show a real hard effort, i.e. a plausible D′.
 * - A 30-minute test the athlete picks: the best 30-minute pace of that run, as the
 *   library's "Run threshold test 30 min" asks for an even, maximal 30 minutes.
 *
 * Paces are rounded up to a whole slower second: a threshold that is too fast would
 * understate rTSS, which is the unsafe direction for load limits.
 */
export const CRITICAL_SPEED_SECONDS = [300, 600, 1200] as const;
/** The length of the threshold run test the athlete can pick: 30 minutes. */
export const TEST_SECONDS = 1800;
/** How far back runs count for a pace estimate. */
export const PACE_ESTIMATE_SPAN_DAYS = 90;
/** Plausible D′ for runners in metres; outside it the efforts are not maximal or GPS is wrong. */
export const D_PRIME_RANGE = { min: 50, max: 600 } as const;
/** Plausible threshold pace in seconds per kilometre (2:30 to 12:00). */
export const PACE_RANGE = { min: 150, max: 720 } as const;

/** One day in milliseconds. */
const dayMs = 86_400_000;

/** One dated run and the best pace (seconds/km) it holds for each duration. */
export type RunPaceCurve = Readonly<{ recordingId: ID; at: number; paceCurve: readonly Effort[] }>;

/** A best effort an estimate rests on, shown to the athlete for review. */
export type PaceBasis = Readonly<{
	/** The unique name of the activity. */
	recordingId: ID;
	/** When it was, in Unix milliseconds. */
	at: number;
	/** How long the effort was, in seconds. */
	seconds: number;
	/** Its pace, in seconds per kilometre. */
	paceSeconds: number;
}>;

/** A threshold pace suggestion, where it came from and from which date it would apply. */
export type PaceEstimate = Readonly<{
	/** Which of the two ways gave the estimate. */
	source: 'critical-speed' | 'thirty-minute-test';
	/** Threshold pace in whole seconds per kilometre. */
	paceSeconds: number;
	/** UTC midnight from which the estimate would apply: its oldest basis run. */
	effectiveFrom: number;
	/** Metres; only for critical speed. */
	dPrimeMetres: number | null;
	/** The efforts it comes from. */
	basis: readonly PaceBasis[];
}>;

/** Whether an effort has a usable value. */
const valid = (effort: Effort | undefined): effort is Effort =>
	!!effort && Number.isFinite(effort.value) && effort.value > 0;
/** A time in words, such as "20 min". */
const minutes = (seconds: number) => `${seconds / 60} min`;

/**
 * Estimate threshold pace as critical speed from the best 5-, 10- and 20-minute paces of
 * runs in the 90 days ending at `now`. Returns the reason instead of a value when fewer
 * than two durations are measured, or when the fit does not look like maximal efforts.
 */
export function estimateCriticalSpeed(
	runs: readonly RunPaceCurve[],
	now: number
): Result<PaceEstimate> {
	const from = now - PACE_ESTIMATE_SPAN_DAYS * dayMs;
	const recent = runs.filter((run) => Number.isFinite(run.at) && run.at >= from && run.at <= now);
	const basis: PaceBasis[] = [];
	for (const seconds of CRITICAL_SPEED_SECONDS) {
		let best: PaceBasis | null = null;
		for (const run of recent) {
			const effort = run.paceCurve.find((item) => item.seconds === seconds);
			if (valid(effort) && (!best || effort.value < best.paceSeconds))
				best = { recordingId: run.recordingId, at: run.at, seconds, paceSeconds: effort.value };
		}
		if (best) basis.push(best);
	}
	if (basis.length < 2)
		return err(
			`Critical speed needs your best pace for at least two of 5, 10 and 20 minutes in the last ${PACE_ESTIMATE_SPAN_DAYS} days; found ${basis.length ? basis.map((item) => minutes(item.seconds)).join(' and ') : 'none'}.`
		);
	// Least squares of distance (m) on time (s): slope is critical speed, intercept D′.
	const points = basis.map((item) => ({
		t: item.seconds,
		d: (item.seconds * 1000) / item.paceSeconds
	}));
	const meanT = points.reduce((sum, p) => sum + p.t, 0) / points.length;
	const meanD = points.reduce((sum, p) => sum + p.d, 0) / points.length;
	const slope =
		points.reduce((sum, p) => sum + (p.t - meanT) * (p.d - meanD), 0) /
		points.reduce((sum, p) => sum + (p.t - meanT) ** 2, 0);
	const dPrime = meanD - slope * meanT;
	if (!(slope > 0) || dPrime < D_PRIME_RANGE.min)
		return err(
			`Your best 5- to 20-minute paces are too close together to show a hard effort (D′ ${Math.round(dPrime)} m, at least ${D_PRIME_RANGE.min} m expected). Run the 30-minute test or a hard race, then try again.`
		);
	if (dPrime > D_PRIME_RANGE.max)
		return err(
			`Your best efforts imply an implausible D′ of ${Math.round(dPrime)} m (at most ${D_PRIME_RANGE.max} m); a GPS error or a mixed-up activity is likely.`
		);
	const paceSeconds = Math.ceil(1000 / slope);
	if (paceSeconds < PACE_RANGE.min || paceSeconds > PACE_RANGE.max)
		return err(`The estimated pace of ${paceSeconds} s/km is outside the plausible range.`);
	return ok({
		source: 'critical-speed',
		paceSeconds,
		effectiveFrom: utcMidnight(Math.min(...basis.map((item) => item.at))),
		dPrimeMetres: Math.round(dPrime),
		basis
	});
}

/** Threshold pace from a run the athlete chose as a 30-minute test: its best 30-minute pace. */
export function estimateFromTest(run: RunPaceCurve): Result<PaceEstimate> {
	const effort = run.paceCurve.find((item) => item.seconds === TEST_SECONDS);
	if (!valid(effort)) return err('This run has no 30 continuous minutes of pace.');
	const paceSeconds = Math.ceil(effort.value);
	if (paceSeconds < PACE_RANGE.min || paceSeconds > PACE_RANGE.max)
		return err(`Its 30-minute pace of ${paceSeconds} s/km is outside the plausible range.`);
	return ok({
		source: 'thirty-minute-test',
		paceSeconds,
		effectiveFrom: utcMidnight(run.at),
		dPrimeMetres: null,
		basis: [
			{ recordingId: run.recordingId, at: run.at, seconds: TEST_SECONDS, paceSeconds: effort.value }
		]
	});
}
