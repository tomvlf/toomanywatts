// SPDX-License-Identifier: Apache-2.0

/**
 * What the athlete could hold on a day, and what that means on a known road. Everything rests on
 * one curve per sport and day: the best efforts of the 90 days up to that day, plus the threshold
 * in effect as the one-hour point. Output is watts for a ride and metres per second for a run.
 * Every result is an estimate; a day without enough data gives null, never a guess.
 *
 * Sources and labels of these numbers: docs/coach-evidence.md.
 */

/** Best efforts count for this many days, as in the FTP and threshold pace estimates. */
export const BEST_WINDOW_DAYS = 90;
/** Threshold is taken as what the athlete holds for about an hour. */
export const THRESHOLD_SECONDS = 3600;
/**
 * How fast output fades past the last known point: output ~ time^-fade. Riegel's rule has running
 * time grow with distance^1.06, which is this exponent for speed. The same kind of curve fits riding,
 * but this exponent for it is our choice.
 */
export const ENDURANCE_FADE = 0.06 / 1.06;
/** The curve is only carried on past an effort of at least this length. */
export const CARRY_ON_FROM_SECONDS = 1200;
/** "How long" stops counting here and says "4 h +". */
export const LONGEST_HOLD_SECONDS = 4 * 3600;
/** A climb or race estimated to take longer than this is not shown. */
export const LONGEST_EVENT_SECONDS = 8 * 3600;
/** Shorter efforts are left out: one-second peaks are noise, and so is GPS speed under a minute. */
export const SHORTEST_EFFORT_SECONDS = { watts: 5, pace: 60 } as const;

/** One day in milliseconds. */
const DAY_MS = 86_400_000;

/** One duration and the output held for it. */
export type HoldPoint = Readonly<{ seconds: number; output: number }>;
/** One activity's best efforts on its UTC day number. */
export type DatedEfforts = Readonly<{ day: number; points: readonly HoldPoint[] }>;
/** Points by rising duration, output never rising. */
export type HoldCurve = readonly HoldPoint[];

/** The UTC day number of a moment. */
export const dayOf = (at: number) => Math.floor(at / DAY_MS);

/** Whether a value is a real number above zero. */
const usable = (value: number) => Number.isFinite(value) && value > 0;

/** The best output per duration over the 90 days ending with `day`, that day included. */
export function bestsOn(efforts: readonly DatedEfforts[], day: number): HoldPoint[] {
	const best = new Map<number, number>();
	for (const effort of efforts) {
		if (effort.day > day || effort.day <= day - BEST_WINDOW_DAYS) continue;
		for (const { seconds, output } of effort.points)
			if (usable(seconds) && usable(output) && output > (best.get(seconds) ?? 0))
				best.set(seconds, output);
	}
	return [...best]
		.map(([seconds, output]) => ({ seconds, output }))
		.sort((a, b) => a.seconds - b.seconds);
}

/**
 * The curve of one day. Who holds an output for an hour also holds it for a minute, so a
 * duration never counts for less than a longer one. Null without any point.
 */
export function holdCurve(bests: readonly HoldPoint[], threshold: number | null): HoldCurve | null {
	const points = new Map(bests.map((point) => [point.seconds, point.output]));
	if (threshold !== null && usable(threshold))
		points.set(THRESHOLD_SECONDS, Math.max(threshold, points.get(THRESHOLD_SECONDS) ?? 0));
	let floor = 0;
	const curve = [...points]
		.sort(([a], [b]) => b - a)
		.map(([seconds, output]) => ({ seconds, output: (floor = Math.max(floor, output)) }))
		.reverse();
	return curve.length ? curve : null;
}

/** Whether the curve has an effort long enough to carry on from. */
const carriesOn = (curve: HoldCurve) => curve.at(-1)!.seconds >= CARRY_ON_FROM_SECONDS;

/** Output held for `seconds`; null outside what the curve knows. */
export function outputFor(curve: HoldCurve, seconds: number): number | null {
	const last = curve.at(-1)!;
	if (!(seconds >= curve[0]!.seconds)) return null;
	if (seconds >= last.seconds) {
		if (seconds === last.seconds) return last.output;
		return carriesOn(curve) ? last.output * (seconds / last.seconds) ** -ENDURANCE_FADE : null;
	}
	const next = curve.findIndex((point) => point.seconds > seconds);
	const [a, b] = [curve[next - 1]!, curve[next]!];
	const share = Math.log(seconds / a.seconds) / Math.log(b.seconds / a.seconds);
	return a.output * (b.output / a.output) ** share;
}

/** How long an output can be held: a time, or only a bound where the curve ends. */
export type Hold = Readonly<{ kind: 'about' | 'under' | 'over'; seconds: number }>;

/** The longest time the curve holds at least `output`. */
export function holdTime(curve: HoldCurve, output: number): Hold | null {
	if (!usable(output)) return null;
	const [first, last] = [curve[0]!, curve.at(-1)!];
	if (output > first.output) return { kind: 'under', seconds: first.seconds };
	let seconds: number;
	if (output <= last.output) {
		if (!carriesOn(curve)) return { kind: 'over', seconds: last.seconds };
		seconds = last.seconds * (last.output / output) ** (1 / ENDURANCE_FADE);
	} else {
		const next = curve.findIndex((point) => point.output < output);
		const [a, b] = [curve[next - 1]!, curve[next]!];
		const share = Math.log(output / a.output) / Math.log(b.output / a.output);
		seconds = a.seconds * (b.seconds / a.seconds) ** share;
	}
	return seconds > LONGEST_HOLD_SECONDS
		? { kind: 'over', seconds: LONGEST_HOLD_SECONDS }
		: { kind: 'about', seconds };
}

/**
 * Seconds to cover `metres` at the hardest even effort: the time whose own output gets exactly
 * that far. `speedOf` turns an output into metres per second. Null when the answer lies outside
 * the curve or takes more than eight hours.
 */
export function eventSeconds(
	curve: HoldCurve,
	metres: number,
	speedOf: (output: number) => number | null
): number | null {
	/** Metres covered in `seconds`; null when the curve or the road has no answer. */
	const reach = (seconds: number) => {
		const output = outputFor(curve, seconds);
		const speed = output === null ? null : speedOf(output);
		return speed === null ? null : speed * seconds;
	};
	let low = curve[0]!.seconds;
	let high = carriesOn(curve) ? LONGEST_EVENT_SECONDS : curve.at(-1)!.seconds;
	const [near, far] = [reach(low), reach(high)];
	if (near === null || far === null || near > metres || far < metres) return null;
	for (let step = 0; step < 48 && high - low > 0.05; step++) {
		const middle = (low + high) / 2;
		const covered = reach(middle);
		if (covered === null) return null;
		if (covered < metres) low = middle;
		else high = middle;
	}
	return (low + high) / 2;
}
