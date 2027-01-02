// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import { coachWords } from '.';
import { en, type CoachWords } from './en';
import { fr } from './fr';
import { nl } from './nl';

afterEach(() => setLocale('en'));

/** Every sentence with holes, filled in, and what must still be readable in it. */
const SENTENCES: readonly [string, (w: CoachWords) => string, readonly string[]][] = [
	['starts tomorrow', (w) => w.starts_in(1), []],
	['starts in days', (w) => w.starts_in(12), ['12']],
	['first', (w) => w.first_up('<A>'), ['<A>']],
	['next', (w) => w.next_up('<A>'), ['<A>']],
	['planned', (w) => w.planned_was('<A>'), ['<A>']],
	['goal was', (w) => w.goal_was('<A>'), ['<A>']],
	['sport done', (w) => w.sport_done('ride', 'Ride'), []],
	['skipped', (w) => w.skipped('ride'), []],
	['marked missed', (w) => w.marked_missed('ride'), []],
	['check held', (w) => w.check_held('ride'), []],
	['none for days', (w) => w.none_for_days('ride', 12), ['12']],
	['none yet', (w) => w.none_yet('ride'), []],
	['too few', (w) => w.too_few('ride'), []],
	['hard unconfirmed', (w) => w.hard_unconfirmed('ride'), []],
	['one hard', (w) => w.why_hard(3, 1, 'ride'), ['3']],
	['more hard', (w) => w.why_hard(3, 2, 'ride'), ['3', '2']],
	['one long', (w) => w.why_long(3, 'ride'), ['3']],
	['last hard, a day', (w) => w.last_hard('ride', 1), ['1']],
	['last hard, days', (w) => w.last_hard('ride', 12), ['12']],
	['within longest', (w) => w.within_longest('<A>', 'ride', '<B>'), ['<A>', '30', '<B>']],
	['planned and done', (w) => w.planned_done('<A>', '<B>'), ['<A>', '<B>']],
	['none on a day', (w) => w.none_on_day('ride', '<A>'), ['<A>']],
	['yesterday hard', (w) => w.yesterday_hard('ride'), []],
	['long day', (w) => w.day_is_long('<A>', 'ride'), ['<A>']],
	['none since', (w) => w.none_since('ride', '<A>'), ['<A>']],
	['no hard ones', (w) => w.no_hard_ones('ride'), []],
	['one unknown', (w) => w.plus_unknown(1), ['1']],
	['more unknown', (w) => w.plus_unknown(2), ['2']],
	['done of', (w) => w.done_of('<A>', '<B>'), ['<A>', '<B>']],
	['swap', (w) => w.swap_with('<A>'), ['<A>']],
	['change none', (w) => w.change_none('<A>', '<B>'), ['<A>', '<B>']],
	['change other', (w) => w.change_other('<A>', '<B>', '<C>'), ['<A>', '<B>', '<C>']],
	[
		'change instead',
		(w) => w.change_instead('<A>', '<B>', '<C>', '<D>'),
		['<A>', '<B>', '<C>', '<D>']
	],
	['threshold pace', (w) => w.threshold_pace('<A>'), ['<A>']],
	['threshold heart rate', (w) => w.threshold_hr(167), ['167']]
];

describe('the sentences of the coach', () => {
	it('are whole in French and Dutch', () => {
		setLocale('fr');
		expect(coachWords().done_of('1 h', '5 h')).toBe('1 h sur 5 h');
		expect(coachWords().skipped('ride')).toBe('Vous avez sauté cette sortie.');
		setLocale('nl');
		expect(coachWords().done_of('1 u', '5 u')).toBe('1 u van 5 u');
	});
	it('know every check the English ones know', () => {
		for (const words of [fr, nl]) {
			expect(Object.keys(words.check_lines)).toEqual(Object.keys(en.check_lines));
			expect(Object.keys(words.held_reasons)).toEqual(Object.keys(en.held_reasons));
			expect(Object.keys(words.checks)).toEqual(Object.keys(en.checks));
		}
	});
	it.each(SENTENCES)('keep what is filled in: %s', (_name, say, holes) => {
		for (const words of [en, fr, nl]) for (const hole of holes) expect(say(words)).toContain(hole);
		for (const words of [fr, nl]) {
			expect(say(words)).not.toBe(say(en));
			expect(say(words)).not.toMatch(/\b(?:the|your|rides?|hard|recorded|days?)\b/i);
		}
	});
	it('say every check in their own words, with and without an answer', () => {
		for (const id of Object.keys(en.check_lines))
			for (const value of [null, 6]) {
				const english = en.check_lines[id]!(value);
				for (const words of [fr, nl]) {
					const line = words.check_lines[id]!(value);
					expect(line).not.toBe(english);
					expect(line.includes('6')).toBe(english.includes('6'));
				}
			}
	});
	it('name no day when a moved workout stays on its day', () => {
		for (const words of [en, fr, nl]) {
			expect(words.change_moved('<A>', null)).toBe('<A>');
			expect(words.change_moved('<A>', '<B>')).toMatch(/^<A> .*<B>$/);
		}
	});
	it('call a sport without a noun of its own a workout', () => {
		expect(fr.skipped('unheard-of')).not.toContain('unheard-of');
		expect(nl.none_yet('unheard-of')).toContain('Nog geen trainingen');
	});
});
