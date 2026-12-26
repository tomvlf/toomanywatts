// SPDX-License-Identifier: Apache-2.0
/**
 * @file Cuts a ride into the pieces that the record shows.
 */

import { PROFILE_STEP_M, type ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import type { RunStep } from '../../application/dto';
import { zoneOfPercent } from '../cockpit';
import { roadPieces, type Piece } from './record';

/** The disc of a ride: its pieces, its length in their unit, and where the ride is on it. */
export type RideDisc = Readonly<{
	/** The pieces, in order. */
	pieces: Piece[];
	/** The whole length: seconds of a workout, or metres of a road. */
	total: number;
	/** Null for a record at rest: on the shelf and on the finish screen. */
	at: number | null;
	/** Whether there is no plan, so the pieces are what was ridden. */
	unplanned?: boolean;
}>;

/** Heights are shares of the reference divided by this, so 130% of it fills the disc. */
const HEADROOM = 1.3;

/**
 * The disc of a workout: one piece per step, `gap: true`, its heights the prescribed power as
 * a share of the threshold divided by 1.3, its tone the zone of the step's average. Watts
 * without an FTP take the hardest step as their reference and keep tone 0; a step with no
 * power target at all leaves the vinyl showing. An extended ramp is two pieces: the ramp
 * without a gap, then level at its end value, as the engine holds it. The place is the seconds
 * before this step plus `inStep` — never the elapsed time, which leaves out skipped seconds.
 */
export function workoutDisc(
	steps: readonly RunStep[],
	durations: readonly number[],
	ftp: number | null,
	place: Readonly<{ index: number; inStep: number }> | null
): RideDisc {
	const hardest = Math.max(
		0,
		...steps
			.flatMap((step) => [step.from.watts, step.to.watts])
			.filter((w): w is number => w !== null)
	);
	const known = ftp !== null && ftp > 0;
	/** The target as a share of the reference, and whether that reference is the threshold. */
	const share = (target: RunStep['from']): { value: number; absolute: boolean } | null => {
		if (target.watts !== null) {
			if (known) return { value: target.watts / ftp, absolute: true };
			return hardest > 0 ? { value: target.watts / hardest, absolute: false } : null;
		}
		if (target.percent !== null) return { value: target.percent / 100, absolute: true };
		return null;
	};
	const pieces: Piece[] = [];
	let from = 0;
	steps.forEach((step, i) => {
		const seconds = durations[i] ?? step.seconds;
		const a = share(step.from);
		const b = share(step.to);
		if (a === null || b === null) {
			from += seconds;
			return;
		}
		const tone =
			a.absolute && b.absolute ? (zoneOfPercent(((a.value + b.value) / 2) * 100) ?? 0) : 0;
		const extension = Math.max(0, seconds - step.seconds);
		if (extension > 0 && a.value !== b.value) {
			// An extended ramp holds its end value, so the extension is a level piece of its own.
			pieces.push({
				from,
				to: from + step.seconds,
				tone,
				heights: [a.value / HEADROOM, b.value / HEADROOM],
				gap: false
			});
			pieces.push({
				from: from + step.seconds,
				to: from + seconds,
				tone,
				heights: [b.value / HEADROOM, b.value / HEADROOM],
				gap: true
			});
		} else {
			pieces.push({
				from,
				to: from + seconds,
				tone,
				heights: [a.value / HEADROOM, b.value / HEADROOM],
				gap: true
			});
		}
		from += seconds;
	});
	const total = steps.reduce((sum, step, i) => sum + (durations[i] ?? step.seconds), 0);
	const at = place
		? steps
				.slice(0, place.index)
				.reduce((sum, step, i) => sum + (durations[i] ?? step.seconds), 0) + place.inStep
		: null;
	return { pieces, total, at };
}

/**
 * The disc of a course: the road as pieces of one steepness, its length in metres, and the
 * distance ridden as the place. Null distance is a record at rest, on the shelf.
 */
export function courseDisc(
	points: readonly ProfilePoint[],
	lengthM: number,
	distanceM: number | null
): RideDisc {
	return {
		pieces: roadPieces(
			points.map((point) => point.alt),
			PROFILE_STEP_M
		),
		total: lengthM,
		at: distanceM
	};
}

/** What the riding screen hands the finish screen: the ridden line and the record it was cut into. */
export type RiddenRecord = Readonly<{
	/** What kind of ride it was. */
	kind: 'workout' | 'course' | 'free' | 'outside';
	/** One point per recorded second, in the disc's own measure. */
	trace: readonly { x: number; value: number | null }[];
	/** The disc of the ride, at rest. */
	disc: RideDisc | null;
}>;

/** One ridden minute of a ride without a plan: its averages, null when nothing was measured. */
export type MinuteReading = Readonly<{ power: number | null; speed: number | null }>;

/** One turn of an unplanned disc, in seconds. */
export const TURN_SECONDS = 3600;

/**
 * The disc of a ride without a plan, and of an outside ride: one turn is an hour, one piece
 * per ridden minute. Average power against the FTP sets the height and the zone; without power
 * or FTP the speed does, at 0.6 of the fastest minute, with tone 0; a minute with neither
 * measured leaves the vinyl showing. The minute being ridden grows, and only the last 59
 * minutes are kept beside it, each at its own place in the hour, so it stays where the needle
 * drew it. `minutes` holds every minute of the ride, the last entry being ridden.
 */
export function unplannedDisc(
	minutes: readonly MinuteReading[],
	ftp: number | null,
	seconds: number | null
): RideDisc {
	const slots = TURN_SECONDS / 60;
	const first = Math.max(0, minutes.length - slots);
	const turn = minutes.slice(first);
	const fastest = Math.max(0, ...turn.map((minute) => minute.speed ?? 0));
	const pieces: Piece[] = [];
	turn.forEach((minute, i) => {
		const from = ((first + i) % slots) * 60;
		const to = from + 60;
		if (minute.power !== null && ftp !== null && ftp > 0) {
			const share = minute.power / ftp;
			pieces.push({
				from,
				to,
				tone: zoneOfPercent(share * 100) ?? 0,
				heights: [share / HEADROOM, share / HEADROOM],
				gap: false
			});
		} else if (minute.speed !== null && fastest > 0) {
			const height = (0.6 * minute.speed) / fastest;
			pieces.push({ from, to, tone: 0, heights: [height, height], gap: false });
		}
	});
	return {
		pieces: pieces.sort((a, b) => a.from - b.from),
		total: TURN_SECONDS,
		at: seconds === null ? null : ((seconds % TURN_SECONDS) + TURN_SECONDS) % TURN_SECONDS,
		unplanned: true
	};
}
