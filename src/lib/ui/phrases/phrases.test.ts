// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import { phrase } from '.';
import { PHRASES } from './phrases';

afterEach(() => setLocale('en'));

/** All source text below src/lib, without tests and this list, quotes unescaped. */
const source = readdirSync('src/lib', { recursive: true, encoding: 'utf8' })
	.filter((name) => /\.(ts|json|svelte)$/.test(name) && !/\.test\.|ui\/phrases/.test(name))
	.map((name) => readFileSync(join('src/lib', name), 'utf8'))
	.join('\n')
	.replace(/\\(['"])/g, '$1');

describe('phrase', () => {
	it('leaves English alone', () => {
		expect(phrase('Location timed out.')).toBe('Location timed out.');
	});
	it('says a sentence with its values, also inside another sentence', () => {
		setLocale('nl');
		expect(phrase('Kan niet starten: Location timed out.')).toBe(
			'Kan niet starten: De locatie liet te lang op zich wachten.'
		);
		expect(
			phrase(
				'ride: strain 812 (weekly load 540 × monotony 1.50) over the prior 14 days. It changes nothing.'
			)
		).toBe(
			'rit: strain 812 (weekbelasting 540 × monotonie 1,50) over de laatste 14 dagen. Dit verandert niets.'
		);
		setLocale('fr');
		expect(phrase('Grows fast: weekly time up to 14% a week (limit 10%).')).toBe(
			'Progression rapide : temps hebdomadaire jusqu’à 14 % de plus par semaine (limite 10 %).'
		);
	});
	it('keeps words it does not know', () => {
		setLocale('fr');
		expect(phrase('Cannot read your climbs: QuotaExceededError')).toBe(
			'Lecture impossible : QuotaExceededError'
		);
	});
});

/** Sentences the code puts together from parts, so they stand nowhere in one piece. */
const STITCHED =
	/^(Trainer (minimum|maximum) |\{1\} rides? (is|are) not analyzed yet|\{1\}: Foster )/;

describe('the list', () => {
	it('uses only values the English sentence has', () => {
		for (const [en, fr, nl] of PHRASES)
			for (const text of [fr, nl])
				for (const hole of text.match(/\{\d\}/g) ?? []) expect(en, text).toContain(hole);
	});
	it('holds only sentences the app still writes', () => {
		const gone = PHRASES.filter(([en]) => {
			if (STITCHED.test(en)) return false;
			// A value may be any `${…}`.
			const pieces = en.split(/\{\d\}/).map((piece) => piece.trim());
			return !pieces.every((piece) => source.includes(piece));
		}).map(([en]) => en);
		expect(gone).toEqual([]);
	});
});
