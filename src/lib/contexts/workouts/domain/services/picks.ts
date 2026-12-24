// SPDX-License-Identifier: Apache-2.0
// Choose workouts for the library page: rank by plainness, take one of each emphasis in turn.
// Ported from proposals/library-time-and-legs/reference.mjs.
import type { Emphasis } from '../model';

/** The four effort levels of the library page. */
export type Feel = 'easy' | 'medium' | 'hard' | 'all-out';

/** The fields a workout needs for picking. Declared here so the domain doesn't import the DTO. */
export interface PickableItem {
	readonly id: string;
	readonly name: string;
	readonly minutes: number;
	/** Whole load points at threshold; null for local workouts. */
	readonly load: number | null;
	readonly emphasis: Emphasis | null;
	readonly shape: string | null;
	readonly effortSeconds: number | null;
	readonly efforts: number | null;
	readonly outline: string | null;
	readonly order: number;
	readonly own: boolean;
}

const FEELS: Record<Feel, readonly Emphasis[]> = {
	easy: ['recovery', 'endurance'],
	medium: ['tempo', 'sweetspot'],
	hard: ['threshold', 'vo2'],
	'all-out': ['anaerobic']
};

/** Sets that leave most of the time empty, or run to many repeats, are rarely what you want. */
function thin(item: PickableItem): number {
	const effortSeconds = item.effortSeconds ?? 0;
	const efforts = item.efforts ?? 0;
	const share = (effortSeconds * efforts) / (item.minutes * 60);
	if (item.shape === 'burst') return Math.max(0, 0.16 - share) * 300;
	if (!['long', 'mid', 'short'].includes(item.shape ?? '')) return 0;
	return Math.max(0, 0.42 - share) * 160 + Math.max(0, efforts - 6) * 6;
}

/** Lower is plainer: fewer different steps first. */
function plainness(item: PickableItem): number {
	const outlineLength = item.outline?.length ?? 0;
	const efforts = item.efforts ?? 0;
	const effortSeconds = item.effortSeconds ?? 0;
	return (
		outlineLength +
		(item.shape === 'mixed' ? 40 : 0) +
		(efforts === 1 && item.shape !== 'steady' ? 26 : 0) +
		(effortSeconds % 60 !== 0 && effortSeconds > 60 ? 24 : 0) +
		(item.minutes % 5 !== 0 ? 4 : 0) +
		thin(item)
	);
}

/** Plainest first, and nearest to the asked length when there is one. */
export function rank<T extends PickableItem>(list: readonly T[], near: number | null): T[] {
	const score = (item: T) =>
		plainness(item) + (near !== null ? Math.abs(item.minutes - near) * 6 : 0);
	return [...list].sort((a, b) => score(a) - score(b) || a.order - b.order);
}

const TURNS: readonly Emphasis[] = [
	'sweetspot',
	'endurance',
	'threshold',
	'tempo',
	'vo2',
	'recovery',
	'anaerobic',
	'test'
];

/** One of each emphasis in turn, so a mixed list looks mixed. */
function takeTurns<T extends PickableItem>(list: readonly T[]): T[] {
	const lanes = TURNS.map((emphasis) => list.filter((item) => item.emphasis === emphasis));
	const longest = Math.max(...lanes.map((lane) => lane.length));
	return Array.from({ length: longest }, (_, i) =>
		lanes.map((lane) => lane[i]).filter(Boolean)
	).flat() as T[];
}

function firstOfEach<T extends PickableItem>(
	list: readonly T[],
	key: (item: T) => string,
	limit = Infinity
): T[] {
	const seen = new Set<string>();
	const kept: T[] = [];
	for (const item of list) {
		if (kept.length >= limit) break;
		const k = key(item);
		if (seen.has(k)) continue;
		seen.add(k);
		kept.push(item);
	}
	return kept;
}

/**
 * Pick workouts for a feel and a duration. At most 13 picks, one per name and emphasis.
 * The room widens over 5, 10, 20, 45 and 999 minutes until there are three.
 */
export function pickWorkouts<T extends PickableItem>(
	items: readonly T[],
	feel: Feel,
	minutes: number
): T[] {
	const pool = items.filter(
		(item) => item.emphasis !== null && FEELS[feel].includes(item.emphasis)
	);
	const longest = minutes >= 180 ? 999 : minutes;
	let picks: T[] = [];
	for (const room of [5, 10, 20, 45, 999]) {
		const close = pool.filter(
			(item) => item.minutes >= minutes - room && item.minutes <= longest + room
		);
		const turns = takeTurns(rank(close, minutes));
		picks = firstOfEach(turns, (item) => `${item.name}/${item.emphasis}`, 13);
		if (picks.length > 2) break;
	}
	return picks;
}

/** What a search shows before anything is typed: eight of about an hour, mixed in effort. */
export function popularWorkouts<T extends PickableItem>(items: readonly T[]): T[] {
	const hour = items.filter((item) => !item.own && item.minutes >= 40 && item.minutes <= 65);
	return firstOfEach(takeTurns(rank(hour, null)), (item) => `${item.name}/${item.emphasis}`, 8);
}

/** A length on the library's slider: 20 to 180 minutes, by 5. */
export const sliderMinutes = (minutes: number): number =>
	Math.min(180, Math.max(20, Math.round(minutes / 5) * 5));

/** 33 bins of workout counts by length, 20 to 180 min by 5. For the bars under the road. */
export function lengthCounts<T extends PickableItem>(
	items: readonly T[],
	feel: Feel
): readonly number[] {
	const pool = items.filter(
		(item) => item.emphasis !== null && FEELS[feel].includes(item.emphasis)
	);
	const counts = Array(33).fill(0);
	for (const item of pool) {
		const bin = Math.min(32, Math.max(0, Math.round((item.minutes - 20) / 5)));
		counts[bin]++;
	}
	return counts;
}
