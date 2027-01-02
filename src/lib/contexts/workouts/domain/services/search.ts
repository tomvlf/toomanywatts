// SPDX-License-Identifier: Apache-2.0
// Search the library by typed words. Ported from proposals/library-time-and-legs/reference.mjs.
// Each rule takes its words away from the ones below it; order matters. English, French and Dutch
// words are read in every language; a chip says what was understood in the active one.
import { hours } from '$lib/shared-kernel/format';
import { EFFORT_KINDS, effortName, emphasisName, type Effort } from '$lib/shared-kernel/effort';
import { getLocale, type Locale } from '$lib/shared-kernel/locale';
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

/** The words on the chips that are not the name of an effort. */
type ChipWords = Readonly<{
	/** At most this length. */
	under: (time: string) => string;
	/** At least this length. */
	over: (time: string) => string;
	/** A fitness test of some minutes. */
	test: (minutes: string) => string;
	/** A training load. */
	load: (load: string) => string;
	/** The same effort all the way. */
	steady: string;
	/** Steps that go up and down. */
	ladder: string;
	/** Very short efforts. */
	bursts: string;
	/** Efforts with rest in between. */
	intervals: string;
}>;
/** The chips in every language. */
const CHIPS: Record<Locale, ChipWords> = {
	en: {
		under: (time) => `Under ${time}`,
		over: (time) => `Over ${time}`,
		test: (minutes) => `${minutes} min test`,
		load: (load) => `Load ${load}`,
		steady: 'Steady',
		ladder: 'Ladder',
		bursts: 'Bursts',
		intervals: 'Intervals'
	},
	fr: {
		under: (time) => `Moins de ${time}`,
		over: (time) => `Plus de ${time}`,
		test: (minutes) => `Test de ${minutes} min`,
		load: (load) => `Charge ${load}`,
		steady: 'Régulier',
		ladder: 'Échelle',
		bursts: 'Efforts courts',
		intervals: 'Intervalles'
	},
	nl: {
		under: (time) => `Onder ${time}`,
		over: (time) => `Boven ${time}`,
		test: (minutes) => `Test van ${minutes} min`,
		load: (load) => `Belasting ${load}`,
		steady: 'Gelijkmatig',
		ladder: 'Ladder',
		bursts: 'Korte stoten',
		intervals: 'Intervallen'
	}
};
/** The chips in the active language. */
const chips = () => CHIPS[getLocale()];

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
	label: chips().under(hours(minutes)),
	test: (item: PickableItem) => item.minutes !== null && item.minutes <= minutes
});

/** A wish for at least this length. */
const over = (minutes: number) => ({
	label: chips().over(hours(minutes)),
	near: minutes,
	test: (item: PickableItem) => item.minutes !== null && item.minutes >= minutes
});

/** A wish for workouts of certain kinds of training. */
const kinds = (label: string, emphases: readonly Emphasis[]) => ({
	label,
	test: (item: PickableItem) => item.emphasis !== null && emphases.includes(item.emphasis)
});
/** A wish for one effort. */
const effort = (wanted: Effort) => () => kinds(effortName(wanted), EFFORT_KINDS[wanted]);
/** A wish for one kind of training. */
const emphasis = (wanted: Emphasis) => () => kinds(emphasisName(wanted), [wanted]);

/** Minutes as people type them. */
const MINUTES = '(?:minutes|minuten|minuut|mins?|m)';
/** How people type a number of hours: "2 h", "1.5 hours", "1h30". */
const HOURS =
	'(\\d+(?:[.,]\\d+)?)\\s*(?:hours?|hrs?|heures?|uur|uren|u|h)\\s*(\\d{1,2})?(?:\\s*(?:minutes|minuten|mins?|m))?\\b';
/** Words that mean "at most". */
const LESS =
	'(?:<|\\b(?:under|at most|less than|up to|moins de|au plus|onder|minder dan|hoogstens)|(?<!vo2 ?)\\bmax)\\s*';
/** Words that mean "at least". */
const MORE =
	'(?:>|\\bover(?!-| ?under)|\\b(?:at least|more than|plus de|au moins|meer dan|minstens|boven))\\s*';
/** Words that mean a fitness test. */
const TEST = '(?:(?:ftp|fitness)\\s+|conditie)?tests?\\b(?:\\s+(?:physique|ftp)\\b)?';

/** A pattern to look for, and what it means when it is found. */
type Rule = [RegExp, (hit: RegExpExecArray) => Omit<SearchTerm, 'from' | 'text'> | null];

/** What the words mean. Order matters: each rule takes its words away from the ones below it. */
const RULES: readonly Rule[] = [
	[
		new RegExp(`\\b(\\d+)\\s*${MINUTES}\\s+${TEST}`),
		([, m]) => ({
			label: chips().test(m!),
			test: (item: PickableItem) => item.emphasis === 'test' && item.name.startsWith(`${m} min`)
		})
	],
	[new RegExp(`\\b${TEST}`), emphasis('test')],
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
	[new RegExp(`${LESS}(\\d+)\\s*${MINUTES}?\\b`), ([, m]) => under(Number(m))],
	[new RegExp(MORE + HOURS), ([, h, m]) => over(total(h, m))],
	[new RegExp(`${MORE}(\\d+)\\s*${MINUTES}?\\b`), ([, m]) => over(Number(m))],
	[/\b(\d):(\d\d)\b/, ([, h, m]) => near(total(h, m))],
	[/\b(?:an? )?half (?:an? )?hour\b|\b(?:une )?demi-heure\b|\b(?:een )?half uur\b/, () => near(30)],
	[/\ban hour\b|\bune heure\b|\been uur\b/, () => near(60)],
	[new RegExp(`\\b${HOURS}`), ([, h, m]) => near(total(h, m))],
	[new RegExp(`\\b(\\d+)\\s*${MINUTES}\\b`), ([, m]) => near(Number(m))],
	[
		/\b(?:load|tss|charge|belasting)\s*(\d+)\b|\b(\d+)\s*(?:load|tss)\b/,
		([, a, b]) => ({
			label: chips().load((a ?? b)!),
			test: (item: PickableItem) => item.load !== null && Math.abs(item.load - Number(a ?? b)) <= 5
		})
	],
	[
		/\bover[- ]?unders?\b/,
		() => ({ label: 'Over-unders', test: (item: PickableItem) => item.shape === 'wave' })
	],
	[/\bsweet ?spot\b|\bss\b/, emphasis('sweetspot')],
	[
		/\bvery easy\b|\brecovery\b|\br[ée]cup[ée]ration\b|\bherstel\b|\bspin\b|\bzone ?1\b|\bz1\b/,
		emphasis('recovery')
	],
	[/\b(?:easy|faciles?|makkelijke?|rustige?)\b/, effort('easy')],
	[/\bendurance\b|\bduur\b|\bzone ?2\b|\bz2\b/, emphasis('endurance')],
	[/\btempo\b|\bzone ?3\b|\bz3\b/, emphasis('tempo')],
	[/\b(?:medium|moyen(?:ne)?s?|gemiddelde?)\b/, effort('medium')],
	[/\b(?:threshold|seuil|drempel)\b|\bftp\b|\bzone ?4\b|\bz4\b/, emphasis('threshold')],
	[/\bvo2 ?(?:max)?\b|\bzone ?5\b|\bz5\b/, emphasis('vo2')],
	[
		/\banaerobic\b|\bana[ée]robie\b|\banaeroob\b|à fond\b|\bmaxima(?:al|le)\b|\bsprints?\b|\ball[- ]out\b|\bzone ?6\b|\bz6\b/,
		emphasis('anaerobic')
	],
	[/\b(?:hard|difficiles?|dure?s?|zwaar|zware)\b/, effort('hard')],
	[
		/\bsteady\b|\br[ée]guli(?:er|[èe]re)s?\b|\bgelijkmatige?\b/,
		() => ({ label: chips().steady, test: (item: PickableItem) => item.name.startsWith('Steady') })
	],
	[
		/\bladders?\b|\bpyramide?s?\b|\bpiramides?\b|[ée]chelles?\b/,
		() => ({ label: chips().ladder, test: (item: PickableItem) => item.shape === 'ladder' })
	],
	[
		/\b(?:bursts?|short|courte?s?|korte?)\b/,
		() => ({ label: chips().bursts, test: (item: PickableItem) => item.shape === 'burst' })
	],
	[
		/\b(?:blocks?|intervals?|repeats?|blocs?|intervalles?|blokken|intervallen)\b/,
		() => ({ label: chips().intervals, test: (item: PickableItem) => (item.efforts ?? 0) > 1 })
	],
	// The names are English, so "longue" and "lange" look for "long" there.
	[
		/\b(?:longues?|lange?)\b/,
		([text]) => ({
			label: text,
			test: (item: PickableItem) => item.name.toLowerCase().includes('long')
		})
	],
	[/\b(\d{2,3})\b/, ([, m]) => near(Number(m))],
	[/\b(?:rides?|runs?|a|an|the|of|for|with|min|minutes?|workouts?|please|and|to)\b/, () => null],
	[/\b(?:sorties?|courses?|s[ée]ances?|une?|les?|la|des?|du|pour|avec|et)\b/, () => null],
	[/\b(?:rit|ritten|loop|minuten|een|het|van|voor|met|en)\b/, () => null]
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
