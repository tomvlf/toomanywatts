// SPDX-License-Identifier: Apache-2.0
// Names a workout from its own steps, because library titles repeat and are often wrong.
// Ported from docs/prototypes/library/data.build.mjs (flatten, fold, describe, code).
import { EMPHASIS_NAMES, type Emphasis } from '$lib/shared-kernel/effort';
import { flattenSwf, percentOf, type SwfWorkout } from './swf';

/** What a library workout mainly trains, from its calibration. */
export type { Emphasis };

/** What the main part looks like. */
export type WorkoutShape =
	'steady' | 'long' | 'mid' | 'short' | 'burst' | 'wave' | 'ladder' | 'mixed' | 'test';

/** One flattened step: seconds, from % of threshold, to % of threshold, phase. */
export type FlatStep = readonly [seconds: number, from: number, to: number, phase: string | null];

/** One decimal. */
const round = (value: number) => Math.round(value * 10) / 10;

/**
 * Every step in riding order as [seconds, from %, to %, phase]; neighbours alike are joined.
 * A range target counts as its midpoint. Starts from the output of flattenSwf.
 */
export function flatten(workout: SwfWorkout): FlatStep[] {
	const flat = flattenSwf(workout);
	if (!flat.ok) return [];
	const out: [number, number, number, string | null][] = [];
	for (const step of flat.value) {
		let from: number;
		let to: number;
		const intensity = step.intensity;
		if (!intensity) {
			from = 0;
			to = 0;
		} else if (intensity.type === 'ramp') {
			const a = percentOf(intensity.start);
			const b = percentOf(intensity.end);
			from = a ?? 0;
			to = b ?? a ?? 0;
		} else if (intensity.type === 'range') {
			const a = percentOf(intensity.min);
			const b = percentOf(intensity.max);
			from = a ?? 0;
			to = b ?? a ?? 0;
		} else {
			const a = percentOf(intensity.value);
			from = a ?? 0;
			to = a ?? 0;
		}
		const referenceSeconds =
			step.seconds ??
			(workout.sport === 'swimming' && step.metres !== null && from + to > 0
				? (step.metres * 200) / (from + to)
				: null);
		if (referenceSeconds === null) continue;
		const seconds = Math.round(referenceSeconds);
		const phase = step.phase;
		const last = out.at(-1);
		if (last && last[1] === last[2] && from === to && last[2] === from && last[3] === phase)
			last[0] += seconds;
		else out.push([seconds, round(from), round(to), phase]);
	}
	return out;
}

/** Whether two steps are exactly alike. */
const same = (a: FlatStep, b: FlatStep) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Repeats folded together: a step, or [count, [steps]], once inside another at most. */
export function fold(
	list: readonly FlatStep[],
	eq: (a: FlatStep, b: FlatStep) => boolean = same
): (FlatStep | [number, FlatStep[]])[] {
	const out: (FlatStep | [number, FlatStep[]])[] = [];
	for (let i = 0; i < list.length;) {
		let best: { size: number; count: number; saved: number } | null = null;
		for (let size = 1; size <= 10 && i + size * 2 <= list.length; size++) {
			let count = 1;
			while (
				i + size * (count + 1) <= list.length &&
				list.slice(i, i + size).every((item, k) => eq(item, list[i + size * count + k]))
			)
				count++;
			const saved = size * (count - 1);
			if (count > 1 && size > 1 && (!best || saved > best.saved)) best = { size, count, saved };
		}
		if (best) {
			out.push([best.count, list.slice(i, i + best.size) as FlatStep[]]);
			i += best.size * best.count;
		} else out.push(list[i++]);
	}
	return out;
}

/** Whether an item is a repeated group rather than a single step. */
const isSet = (item: FlatStep | [number, FlatStep[]]): item is [number, FlatStep[]] =>
	Array.isArray(item[1]);

/** Whether two items, groups included, are exactly alike. */
const eqDeep = (a: FlatStep | [number, FlatStep[]], b: FlatStep | [number, FlatStep[]]) =>
	JSON.stringify(a) === JSON.stringify(b);

/** "48:05" reads as 48 min; short efforts keep their seconds. */
const say = (long: number) => {
	const s = long >= 600 ? Math.round(long / 60) * 60 : long;
	return s < 60
		? `${s} s`
		: s % 60
			? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
			: `${s / 60} min`;
};

/** The average intensity of a step, in % of threshold. */
const pct = (seg: FlatStep) => (seg[1] + seg[2]) / 2;

/** The app's name for each sport of the format. */
const NAMED_SPORT = { cycling: 'ride', running: 'run', swimming: 'swim', rowing: 'row' } as const;
/** A sport whose workouts get a name. */
type NamedSport = (typeof NAMED_SPORT)[SwfWorkout['sport']];

/**
 * What the rider does in the main part, read from the steps alone.
 * Returns [name, shape, seconds of one effort, how many efforts].
 * Emphasis comes in as an argument; this module never decides it.
 */
export function describeWorkout(
	all: readonly FlatStep[],
	item: { sport: NamedSport; emphasis: Emphasis | null }
): [name: string, shape: WorkoutShape, seconds: number, count: number] {
	const main = all.filter((s) => s[3] !== 'warmup' && s[3] !== 'cooldown');
	const steps = main.length ? main : all;
	const total = all.reduce((sum, s) => sum + s[0], 0);
	// An effort is a stretch at the workout's own hard zone, bounded by easier riding.
	const FLOORS: Record<string, number> = {
		anaerobic: 119,
		vo2: 104,
		threshold: 91,
		sweetspot: 84
	};
	const base = item.sport === 'run' ? 82 : 76;
	/** The efforts at or above a percentage, with the rest after each. */
	const find = (floor: number) => {
		const efforts: { s: number; parts: FlatStep[]; rest: number }[] = [];
		let open: { s: number; parts: FlatStep[]; rest: number } | null = null;
		for (const step of steps) {
			if (pct(step) >= floor) {
				open ??= { s: 0, parts: [], rest: 0 };
				open.s += step[0];
				open.parts.push(step);
			} else {
				if (open) efforts.push(open);
				if (open) open.rest = step[0];
				open = null;
			}
		}
		if (open) efforts.push(open);
		return efforts;
	};
	/** The total seconds of these efforts. */
	const sum = (list: { s: number }[]) => list.reduce((all, e) => all + e.s, 0);
	let efforts = find(base);
	/** True when an effort goes up and down, instead of staying level. */
	const wavy = (e: { parts: FlatStep[] }) => {
		if (e.parts.length < 4) return false;
		let turns = 0;
		for (let i = 2; i < e.parts.length; i++) {
			// A turn counts only if both changes are at least 4 points (D12).
			const d1 = pct(e.parts[i]) - pct(e.parts[i - 1]);
			const d2 = pct(e.parts[i - 1]) - pct(e.parts[i - 2]);
			if (d1 * d2 < 0 && Math.abs(d1) >= 4 && Math.abs(d2) >= 4) turns++;
		}
		return turns >= 2;
	};
	let hard = sum(efforts);
	if (item.emphasis === 'test') {
		const rising = steps.length > 7 && steps.every((s, i) => !i || pct(s) >= pct(steps[i - 1]) - 1);
		const longest = [...efforts].sort((a, b) => b.s - a.s)[0];
		return [rising ? 'Ramp test' : longest ? `${say(longest.s)} test` : 'Test', 'test', 0, 0];
	}
	const easy = item.emphasis === 'recovery' || item.emphasis === 'endurance';
	if (!efforts.length || hard < 90 || (easy && hard < total * 0.3)) {
		const equal = efforts.length && efforts.every((e) => e.s === efforts[0].s);
		const extra = !equal
			? `${efforts.length} efforts`
			: `${efforts.length > 1 ? `${efforts.length} × ` : ''}${say(efforts[0].s)}`;
		if (hard > 0) return [`Steady + ${extra}`, 'steady', total, 1];
		const flat = steps.filter((s) => s[1] === s[2]).map(pct);
		const spread = flat.length ? Math.max(...flat) - Math.min(...flat) : 0;
		return [spread < 12 ? 'Steady' : 'Rolling', 'steady', total, 1];
	}
	const waves = efforts.filter(wavy);
	if (sum(waves) > hard * 0.5) {
		const s = waves[0].s;
		const equal = waves.every((e) => Math.abs(e.s - s) < 45);
		return [
			waves.length === 1
				? `Over-unders ${say(s)}`
				: equal
					? `Over-unders ${waves.length} × ${say(s)}`
					: `Over-unders × ${waves.length}`,
			'wave',
			s,
			waves.length
		];
	}
	const focused = find(FLOORS[item.emphasis ?? ''] ?? base);
	if (sum(focused) >= 40 && item.sport !== 'run') {
		efforts = focused;
		hard = sum(efforts);
	}
	// The effort length that holds most of the hard time names the workout.
	const by = new Map<number, { s: number; parts: FlatStep[]; rest: number }[]>();
	for (const e of efforts) by.set(e.s, [...(by.get(e.s) ?? []), e]);
	const sets = [...by].map(([s, list]) => ({ s, n: list.length, time: s * list.length, list }));
	sets.sort((a, b) => b.time - a.time);
	const top = sets[0];
	const lengths = sets.map((set) => set.s);
	/** Names an effort by its length. */
	const shape = (s: number): WorkoutShape =>
		s >= 480 ? 'long' : s >= 170 ? 'mid' : s > 60 ? 'short' : 'burst';
	if (top.time < hard * 0.55 && sets.length > 2) {
		const order = efforts.map((e) => e.s);
		const down = order.every((s, i) => !i || s <= order[i - 1]);
		const up = order.every((s, i) => !i || s >= order[i - 1]);
		const peak = order.indexOf(Math.max(...order));
		const pyramid =
			peak > 0 &&
			peak < order.length - 1 &&
			order.every((s, i) => !i || (i <= peak ? s >= order[i - 1] : s <= order[i - 1]));
		if (order.length > 2 && order.length < 9 && (down || up || pyramid)) {
			const text = order.every((s) => s % 60 === 0)
				? `${order.map((s) => s / 60).join('-')} min`
				: `${order.length} efforts`;
			return [
				`${pyramid ? 'Pyramid' : 'Ladder'} ${text}`,
				'ladder',
				Math.max(...order),
				order.length
			];
		}
		return [`Mixed, ${efforts.length} efforts`, 'mixed', Math.max(...lengths), efforts.length];
	}
	const rests = top.list.slice(0, -1).map((e) => e.rest);
	const rest = rests.sort((a, b) => a - b)[Math.floor(rests.length / 2)] ?? 0;
	if (top.s <= 60 && top.n >= 4 && rest) {
		// Sets of bursts: a longer rest splits them.
		let groups = 1;
		for (const r of top.list.slice(0, -1).map((e) => e.rest)) if (r > rest * 2.5) groups++;
		const each = top.n / groups;
		const count = groups > 1 && Number.isInteger(each) ? `${groups} × ${each}` : `${top.n}`;
		const unit =
			rest <= 120 && (top.s < 60 || rest < 60)
				? rest < 60 || (top.s < 60 && rest === 60)
					? `${top.s}/${rest} s`
					: `${top.s} s`
				: say(top.s);
		return [`${count} × ${unit}`, 'burst', top.s, top.n];
	}
	return [`${top.n} × ${say(top.s)}`, shape(top.s), top.s, top.n];
}

/** The outline code: every step in order, seconds and % of threshold, with repeats folded. */
export function code(list: (FlatStep | [number, FlatStep[]])[]): string {
	return list
		.map((x) =>
			isSet(x) ? `${x[0]}(${code(x[1])})` : `${x[0]}@${x[1]}${x[2] === x[1] ? '' : `~${x[2]}`}`
		)
		.join(' ');
}

/** Build the outline string for a workout: flatten, fold twice, then encode. */
export function outlineOf(workout: SwfWorkout): string | null {
	const all = flatten(workout);
	if (!all.length) return null;
	const bare = all.map((s) => [s[0], s[1], s[2], s[3]] as FlatStep);
	const folded1 = fold(bare);
	const folded2 = fold(folded1 as FlatStep[], eqDeep as never);
	return code(folded2);
}

/** Name a swimming workout from its distance efforts, such as "10 × 100 m". */
function distanceName(
	workout: SwfWorkout,
	emphasis: Emphasis | null
): { name: string; shape: WorkoutShape; effortSeconds: number; efforts: number } | null {
	if (workout.sport !== 'swimming') return null;
	const flat = flattenSwf(workout);
	if (!flat.ok || !flat.value.length) return null;
	const efforts = flat.value.filter((step) => step.effort !== 'rest' && step.metres !== null);
	const timedMainWork = flat.value.some(
		(step) => step.effort !== 'rest' && step.seconds !== null && step.phase === 'main'
	);
	if (!efforts.length || timedMainWork || efforts.some((step) => step.metres === null)) return null;
	const first = efforts[0];
	const equal = efforts.every((step) => step.metres === first.metres);
	return {
		name: equal
			? efforts.length === 1
				? `${first.metres} m`
				: `${efforts.length} × ${first.metres} m`
			: efforts.map((step) => `${step.metres} m`).join(' + '),
		shape: emphasis === 'test' ? 'test' : equal ? 'mid' : 'mixed',
		effortSeconds: 0,
		efforts: efforts.length
	};
}

/** The short name for a workout, from its steps and emphasis. */
export function shortName(
	workout: SwfWorkout,
	emphasis: Emphasis | null
): { name: string; shape: WorkoutShape; effortSeconds: number; efforts: number } {
	const distance = distanceName(workout, emphasis);
	if (distance) return distance;
	const all = flatten(workout);
	if (!all.length) {
		return { name: workout.title, shape: 'steady', effortSeconds: 0, efforts: 0 };
	}
	const [name, shape, effortSeconds, efforts] = describeWorkout(all, {
		sport: NAMED_SPORT[workout.sport],
		emphasis
	});
	return { name, shape, effortSeconds, efforts };
}

/** The complete title, built from the short name (D2). */
export function fullTitle(name: string, sport: NamedSport, emphasis: Emphasis | null): string {
	// Runs, swims and tests: the short name itself.
	if (sport === 'run' || sport === 'swim' || emphasis === 'test') return name;
	// All others: the emphasis label, then the short name with its first letter lowercased.
	const label = emphasis ? EMPHASIS_NAMES[emphasis] : '';
	const lowered = name.charAt(0).toLowerCase() + name.slice(1);
	return label ? `${label} ${lowered}` : name;
}
