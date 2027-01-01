// SPDX-License-Identifier: Apache-2.0
// Search the library by typed words. Ported from proposals/library-time-and-legs/reference.mjs.
// Each rule takes its words away from the ones below it; order matters.
import { hours } from '$lib/shared-kernel/format';
import { EFFORT_KINDS, EFFORT_NAMES } from '$lib/shared-kernel/effort';
import type { Emphasis } from '../model';
import { rank, type PickableItem } from './picks';

/** One wish that was read from the typed text. */
export interface SearchTerm {
	/** The words on its chip. */
	readonly label: string;
	/** Where it begins in the typed text. */
	readonly from: number;
	/** The typed words themselves. */
	readonly text: string;
	/** The length it asks for, in minutes; only when it asks for one. */
	readonly near?: number;
	/** Whether a workout fits the wish. */
	readonly test: (item: PickableItem) => boolean;
}

/** What a search found. */
export interface SearchResult<T extends PickableItem> {
	/** The wishes that were understood. */
	readonly terms: readonly SearchTerm[];
	/** The words that were not understood. */
	readonly unknown: readonly string[];
	/** The workouts that fit, best first. */
	readonly hits: readonly T[];
}

/** Seconds as people say them: "30 s", "1:30" or "4 min". */
const clock = (s: number) =>
	s < 60
		? `${s} s`
		: s % 60
			? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
			: `${s / 60} min`;

/** Hours and minutes together, in minutes. A comma counts as a decimal point. */
const total = (h: string, m?: string) =>
	Math.round(parseFloat(h.replace(',', '.')) * 60) + Number(m ?? 0);

/** A wish for about this length: 8% off is fine, and always 5 minutes. */
const near = (minutes: number) => ({
	label: hours(minutes),
	near: minutes,
	test: (item: PickableItem) =>
		item.minutes !== null && Math.abs(item.minutes - minutes) <= Math.max(5, minutes * 0.08)
});

/** A wish for at most this length. */
const under = (minutes: number) => ({
	label: `Under ${hours(minutes)}`,
	test: (item: PickableItem) => item.minutes !== null && item.minutes <= minutes
});

/** A wish for at least this length. */
const over = (minutes: number) => ({
	label: `Over ${hours(minutes)}`,
	near: minutes,
	test: (item: PickableItem) => item.minutes !== null && item.minutes >= minutes
});

/** A wish for certain kinds of effort. */
const effort =
	(label: string, ...emphases: Emphasis[]) =>
	(): Omit<SearchTerm, 'from' | 'text'> => ({
		label,
		test: (item) => item.emphasis !== null && emphases.includes(item.emphasis)
	});

/** How people type a number of hours: "2 h", "1.5 hours", "1h30". */
const HOURS =
	'(\\d+(?:[.,]\\d+)?)\\s*(?:hours?|hrs?|h)\\s*(\\d{1,2})?(?:\\s*(?:minutes|mins?|m))?\\b';
/** Words that mean "at most". */
const LESS = '(?:<|\\bunder|(?<!vo2 ?)\\bmax|\\bat most|\\bless than|\\bup to)\\s*';
/** Words that mean "at least". */
const MORE = '(?:>|\\bover(?!-| ?under)|\\bat least|\\bmore than)\\s*';
/** Words that mean a fitness test. */
const TEST = '(?:(?:ftp|fitness)\\s+)?tests?\\b';

/** A pattern to look for, and what it means when it is found. */
type Rule = [RegExp, (hit: RegExpExecArray) => Omit<SearchTerm, 'from' | 'text'> | null];

/** What the words mean. Order matters: each rule takes its words away from the ones below it. */
const RULES: readonly Rule[] = [
	[
		new RegExp(`\\b(\\d+)\\s*(?:minutes|mins?|m)\\s+${TEST}`),
		([, m]) => ({
			label: `${m} min test`,
			test: (item: PickableItem) => item.emphasis === 'test' && item.name.startsWith(`${m} min`)
		})
	],
	[new RegExp(`\\b${TEST}`), effort('Fitness test', 'test')],
	[
		/\b(\d+)\s*[x×*]\s*(\d+)(?![\d/])(?:\s*(sec|s|min|m|'|")(?![a-z\d]))?/,
		([, n, d, unit]) => {
			// Without a unit, 3x12 means minutes and 6x40 means seconds.
			const seconds =
				/^(s|sec|")$/.test(unit ?? '') || (!unit && Number(d) >= 40) ? Number(d) : Number(d) * 60;
			return {
				label: `${n} × ${clock(seconds)}`,
				test: (item: PickableItem) => item.efforts === Number(n) && item.effortSeconds === seconds
			};
		}
	],
	[
		/\b(\d+)\s*\/\s*(\d+)\b/,
		([, on, off]) => ({
			label: `${on}/${off} s`,
			test: (item: PickableItem) =>
				item.name.includes(`${on}/${off} s`) ||
				(item.shape === 'burst' &&
					item.effortSeconds === Number(on) &&
					item.outline?.includes(` ${off}@`) === true)
		})
	],
	[new RegExp(LESS + HOURS), ([, h, m]) => under(total(h, m))],
	[new RegExp(`${LESS}(\\d+)\\s*(?:minutes|mins?|m)?\\b`), ([, m]) => under(Number(m))],
	[new RegExp(MORE + HOURS), ([, h, m]) => over(total(h, m))],
	[new RegExp(`${MORE}(\\d+)\\s*(?:minutes|mins?|m)?\\b`), ([, m]) => over(Number(m))],
	[/\b(\d):(\d\d)\b/, ([, h, m]) => near(total(h, m))],
	[/\b(?:an? )?half (?:an? )?hour\b/, () => near(30)],
	[/\ban hour\b/, () => near(60)],
	[new RegExp(`\\b${HOURS}`), ([, h, m]) => near(total(h, m))],
	[/\b(\d+)\s*(?:minutes|mins?|m)\b/, ([, m]) => near(Number(m))],
	[
		/\b(?:load|tss)\s*(\d+)\b|\b(\d+)\s*(?:load|tss)\b/,
		([, a, b]) => ({
			label: `Load ${a ?? b}`,
			test: (item: PickableItem) => item.load !== null && Math.abs(item.load - Number(a ?? b)) <= 5
		})
	],
	[
		/\bover[- ]?unders?\b/,
		() => ({ label: 'Over-unders', test: (item: PickableItem) => item.shape === 'wave' })
	],
	[/\bsweet ?spot\b|\bss\b/, effort('Sweet spot', 'sweetspot')],
	[/\bvery easy\b|\brecovery\b|\bspin\b|\bzone ?1\b|\bz1\b/, effort('Recovery', 'recovery')],
	[/\beasy\b/, effort(EFFORT_NAMES.easy, ...EFFORT_KINDS.easy)],
	[/\bendurance\b|\bzone ?2\b|\bz2\b/, effort('Endurance', 'endurance')],
	[/\btempo\b|\bzone ?3\b|\bz3\b/, effort('Tempo', 'tempo')],
	[/\bmedium\b/, effort(EFFORT_NAMES.medium, ...EFFORT_KINDS.medium)],
	[/\bthreshold\b|\bftp\b|\bzone ?4\b|\bz4\b/, effort('Threshold', 'threshold')],
	[/\bvo2 ?(?:max)?\b|\bzone ?5\b|\bz5\b/, effort('VO2 max', 'vo2')],
	[
		/\banaerobic\b|\bsprints?\b|\ball[- ]out\b|\bzone ?6\b|\bz6\b/,
		effort('Anaerobic', 'anaerobic')
	],
	[/\bhard\b/, effort(EFFORT_NAMES.hard, ...EFFORT_KINDS.hard)],
	[
		/\bsteady\b/,
		() => ({ label: 'Steady', test: (item: PickableItem) => item.name.startsWith('Steady') })
	],
	[
		/\bladders?\b|\bpyramids?\b/,
		() => ({ label: 'Ladder', test: (item: PickableItem) => item.shape === 'ladder' })
	],
	[
		/\bbursts?\b|\bshort\b/,
		() => ({ label: 'Bursts', test: (item: PickableItem) => item.shape === 'burst' })
	],
	[
		/\bblocks?\b|\bintervals?\b|\brepeats?\b/,
		() => ({ label: 'Intervals', test: (item: PickableItem) => (item.efforts ?? 0) > 1 })
	],
	[/\b(\d{2,3})\b/, ([, m]) => near(Number(m))],
	[/\b(?:rides?|runs?|a|an|the|of|for|with|min|minutes?|workouts?|please|and|to)\b/, () => null]
];

/** Read the text into terms, in the order they were typed. */
function parse<T extends PickableItem>(items: readonly T[], typed: string) {
	/** True when the name contains the word. */
	const named = (item: PickableItem, word: string) => item.name.toLowerCase().includes(word);
	let left = typed.toLowerCase();
	const terms: SearchTerm[] = [];
	for (const [pattern, make] of RULES) {
		pattern.lastIndex = 0;
		for (let hit = pattern.exec(left); hit; hit = pattern.exec(left)) {
			const [text] = hit;
			const term = make(hit);
			if (term) terms.push({ ...term, text, from: hit.index });
			left =
				left.slice(0, hit.index) + ' '.repeat(text.length) + left.slice(hit.index + text.length);
		}
	}
	// A word no rule explains still searches the names.
	const unknown: string[] = [];
	for (const { 0: word, index: from } of left.matchAll(/[\p{L}\d]{2,}/gu)) {
		if (items.some((item) => named(item, word)))
			terms.push({
				label: word,
				text: word,
				from,
				test: (item) => named(item, word)
			});
		else unknown.push(word);
	}
	return { terms: terms.sort((a, b) => a.from - b.from), unknown };
}

/** Cut a term out of the typed text by position, not by replacing text. */
export function withoutTerm(typed: string, term: { from: number; text: string }): string {
	return (
		typed.slice(0, term.from) +
		' '.repeat(term.text.length) +
		typed.slice(term.from + term.text.length)
	);
}

/** Search the library. Terms are ANDed; unknown words are reported but ignored. */
export function searchLibrary<T extends PickableItem>(
	items: readonly T[],
	typed: string
): SearchResult<T> {
	const { terms, unknown } = parse(items, typed);
	// Your own workouts have no calibration, so a term also matches the words in their names.
	const matches = (item: T, term: SearchTerm) =>
		term.test(item) || (item.own && item.name.toLowerCase().includes(term.text));
	const found = terms.length ? items.filter((i) => terms.every((term) => matches(i, term))) : [];
	// Rank: own workouts first, then library ranked by plainness and proximity.
	const nearTerm = terms.find((term) => term.near !== undefined);
	const ranked = rank(
		found.filter((item) => !item.own),
		nearTerm?.near ?? null
	);
	// Drop twins: the same name, emphasis and minutes.
	const seen = new Set<string>();
	const hits: T[] = [];
	for (const item of [...found.filter((i) => i.own), ...ranked]) {
		const key = `${item.name}/${item.emphasis}/${item.minutes}`;
		if (seen.has(key)) continue;
		seen.add(key);
		hits.push(item);
	}
	return { terms, unknown, hits };
}
