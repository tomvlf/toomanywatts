// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the steps of a workout into a few hills for the picture of Home, with the words above
 * them. A workout from the library has up to eighty steps, but a phone has room for about six hills
 * and three labels: hard parts close together become one hill, and a set gets one label.
 */
import type { EffortBlock } from '$lib/shared-kernel/effort';
import { formatNumber } from '$lib/shared-kernel/format';
import type { HomePicture, HomeSteps } from '$lib/ui/art/home.js';

/** Words above some hills: those from `from` to `to`, counting the hard parts from the left. */
export type HillName = Readonly<{ text: string; from: number; to: number }>;
/** The workout as the drawing wants it, and the words above it. */
export type Hills = Readonly<{ steps: HomeSteps; names: readonly HillName[] }>;
/** Words with their place on the picture, in pixels: the middle of their lower edge. */
export type HillLabel = Readonly<{ text: string; x: number; y: number }>;

/** One hard part, with its distance when the workout prescribes one. */
type Part = Readonly<{ seconds: number; metres: number | null }>;

/** A stretch of the workout. */
type Piece = Readonly<{
	/** How long it lasts. */
	seconds: number;
	/** How hard it is, as a share of the threshold. */
	share: number;
	/** The hard parts in it; none for an easy stretch. */
	parts: readonly Part[];
	/** The longest rest between those parts, in seconds. */
	rest: number;
}>;
/** Words that still look for a place. */
type Group = Readonly<{
	/** The first and the last of their hills. */
	from: number;
	/** The last of their hills. */
	to: number;
	/** Where those hills begin, in seconds from the start. */
	left: number;
	/** Where they end. */
	right: number;
	/** The hard parts and their optional distances. */
	parts: readonly Part[];
	/** The longest rest between them, in seconds. */
	rest: number;
}>;

/** From this share of the threshold a step is a hill of its own; the drawing uses the same limit. */
const HARD = 0.75;
/** Hard parts closer together than this share of the workout become one hill. */
const NEAR = 0.055;
/** The least width of a hill, as a share of the workout. */
const LEAST = 0.025;
/** The width of one letter on the narrowest phone, as a share of the picture. */
const LETTER = 0.023;

/** Adds numbers up. */
const sum = (list: readonly number[]) => list.reduce((total, value) => total + value, 0);
/** The average effort of some stretches, where a longer one counts more. */
const average = (list: readonly Piece[]) =>
	sum(list.map(({ seconds, share }) => seconds * share)) / sum(list.map(({ seconds }) => seconds));

/** Joins neighbors of the same kind: hard parts to one hard part, easy ones to one easy one. */
function join(list: readonly Piece[]): Piece[] {
	const joined: Piece[] = [];
	for (const piece of list) {
		const last = joined.at(-1);
		if (!last || !last.parts.length !== !piece.parts.length) {
			joined.push(piece);
			continue;
		}
		const seconds = last.seconds + piece.seconds;
		const previous = [...last.parts, ...piece.parts];
		const metres = previous.every((part) => part.metres !== null)
			? sum(previous.map((part) => part.metres!))
			: null;
		const parts = piece.parts.length ? [{ seconds, metres }] : [];
		joined[joined.length - 1] = { seconds, share: average([last, piece]), parts, rest: 0 };
	}
	return joined;
}

/** Leaves out the short hard minutes of a warm-up: they are not what the workout is about. */
function mainParts(list: readonly Piece[]): Piece[] {
	const parts = list.flatMap((piece) => piece.parts);
	const seconds = parts.map((part) => part.seconds);
	const longest = Math.max(0, ...seconds);
	/** Whether a part is short, and there are too few like it to be a set. */
	const minor = (length: number) =>
		length < longest / 4 &&
		sum(seconds.filter((part) => part < longest / 4)) < 0.15 * sum(seconds);
	return join(
		list.map((piece) =>
			piece.parts.some((part) => minor(part.seconds))
				? { ...piece, share: Math.min(piece.share, HARD - 0.05), parts: [] }
				: piece
		)
	);
}

/** Makes one hill of hard parts that are too close together to be seen apart. */
function mergeNear(list: readonly Piece[], total: number): Piece[] {
	const pieces = [...list];
	for (;;) {
		let [best, near] = [-1, NEAR * total];
		for (let i = 0; i + 2 < pieces.length; i++) {
			const [a, rest, b] = [pieces[i]!, pieces[i + 1]!, pieces[i + 2]!];
			const apart = a.seconds / 2 + rest.seconds + b.seconds / 2;
			// A long rest is never filled up, however short the hard parts beside it are.
			const wide = rest.seconds > 2 * Math.max(a.seconds, b.seconds);
			if (a.parts.length && apart < near && !wide) [best, near] = [i, apart];
		}
		if (best < 0) return pieces;
		const [a, rest, b] = pieces.slice(best, best + 3) as [Piece, Piece, Piece];
		pieces.splice(best, 3, {
			seconds: a.seconds + rest.seconds + b.seconds,
			share: average([a, b]),
			parts: [...a.parts, ...b.parts],
			rest: Math.max(a.rest, rest.seconds, b.rest)
		});
	}
}

/** Gives a very short hard part the least width, taken from the easier time around it. */
function widen(list: readonly Piece[], total: number): Piece[] {
	const seconds = list.map((piece) => piece.seconds);
	list.forEach((piece, i) => {
		const short = LEAST * total - piece.seconds;
		if (!piece.parts.length || short <= 0) return;
		for (const side of [i - 1, i + 1])
			if ((seconds[side] ?? 0) > short) {
				seconds[side]! -= short / 2;
				seconds[i]! += short / 2;
			}
	});
	return list.map((piece, i) => ({ ...piece, seconds: seconds[i]! }));
}

/** A length in words: "30 s", "90 s", "12 min" or "2.5 min". */
const lengthOf = (seconds: number) =>
	seconds < 120 && Math.round(seconds) % 60
		? `${Math.round(seconds / 5) * 5} s`
		: `${Math.round(seconds / 30) / 2} min`;
/** The lengths to compare and print: metres only when every part has one, else seconds. */
function lengths(parts: readonly Part[]): { values: number[]; metres: boolean } {
	const metres = parts.length > 0 && parts.every((part) => part.metres !== null);
	return {
		values: parts.map((part) => (metres ? part.metres! : part.seconds)),
		metres
	};
}

/** Whether hard parts are about as long as each other. */
const alike = (parts: readonly Part[]) => {
	const { values } = lengths(parts);
	return Math.min(...values) >= Math.max(...values) * 0.8;
};
/** What a set is: "5 × 3 min" or "5 × 400 m" when its parts are alike. */
function wordsOf(parts: readonly Part[]): string {
	const { values, metres } = lengths(parts);
	if (!alike(parts))
		return metres
			? `${formatNumber(sum(values))} m`
			: `${Math.round(sum(values) / 60)} min`;
	const length = sum(values) / values.length;
	return `${parts.length > 1 ? `${parts.length} × ` : ''}${
		metres ? `${formatNumber(length)} m` : lengthOf(length)
	}`;
}

/** Puts two neighbors under the same words. */
const together = (a: Group, b: Group): Group => ({
	from: a.from,
	to: b.to,
	left: a.left,
	right: b.right,
	parts: [...a.parts, ...b.parts],
	rest: Math.max(a.rest, b.left - a.right, b.rest)
});

/** The words above the hills; neighbors share theirs when there is no room for both. */
function namesOf(list: readonly Piece[], total: number): HillName[] {
	let [at, count] = [0, 0];
	const groups: Group[] = [];
	for (const { seconds, parts, rest } of list) {
		if (parts.length)
			groups.push({ from: count, to: count++, left: at, right: at + seconds, parts, rest });
		at += seconds;
	}
	/** The room between the words of two neighbors, as a share of the picture. */
	const free = (a: Group, b: Group) =>
		(b.left + b.right - a.left - a.right) / 2 / total -
		((wordsOf(a.parts).length + wordsOf(b.parts).length) * LETTER) / 2 -
		0.02;
	for (;;) {
		let [best, least] = [-1, 0];
		for (let i = 0; i + 1 < groups.length; i++) {
			const room = free(groups[i]!, groups[i + 1]!);
			if (room < least) [best, least] = [i, room];
		}
		if (best < 0) break;
		groups.splice(best, 2, together(groups[best]!, groups[best + 1]!));
	}
	// The same part again after the same rest belongs to the set beside it, and so does the rest of
	// a set with parts of different lengths.
	for (let i = 0; i + 1 < groups.length;) {
		const [a, b] = [groups[i]!, groups[i + 1]!];
		const [inside, between] = [Math.max(a.rest, b.rest), b.left - a.right];
		const same = alike([...a.parts, ...b.parts]) || !alike(a.parts) || !alike(b.parts);
		if (inside && between <= inside * 1.5 && same) groups.splice(i, 2, together(a, b));
		else i++;
	}
	return groups.map(({ from, to, parts }) => ({ text: wordsOf(parts), from, to }));
}

/** The hills of a workout. Without known steps it is one low hill as long as the workout. */
export function hillsOf(blocks: readonly EffortBlock[] | null, minutes: number): Hills {
	const pieces = (blocks ?? [])
		.filter(({ seconds }) => seconds > 0)
		.map(({ seconds, from, to, metres }): Piece => {
			const share = (from + to) / 200;
			return {
				seconds,
				share,
				parts: share >= HARD ? [{ seconds, metres: metres ?? null }] : [],
				rest: 0
			};
		});
	if (!pieces.length) return { steps: [[Math.max(1, minutes), 0.6]], names: [] };
	const total = sum(pieces.map(({ seconds }) => seconds));
	const hills = widen(mergeNear(mainParts(join(pieces)), total), total);
	return {
		steps: hills.map(({ seconds, share }) => [seconds / 60, share] as const),
		names: namesOf(hills, total)
	};
}

/** Puts the words above their hills, clear of both edges of a picture `w` pixels wide. */
export const labelsOn = (
	names: readonly HillName[],
	tops: HomePicture['tops'],
	w: number
): HillLabel[] =>
	names.flatMap(({ text, from, to }) => {
		const own = tops.slice(from, to + 1);
		if (!own.length) return [];
		const edge = text.length * 5 + 8;
		const middle = (own[0]!.x + own.at(-1)!.x) / 2;
		return [
			{
				text,
				x: Math.min(w - edge, Math.max(edge, middle)),
				y: Math.min(...own.map(({ y }) => y))
			}
		];
	});
