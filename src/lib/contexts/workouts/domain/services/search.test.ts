// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import type { PickableItem } from './picks';
import { searchLibrary, withoutTerm } from './search';

let order = 0;
const item = (values: Partial<PickableItem>): PickableItem => ({
	id: `w${++order}`,
	name: 'Workout',
	minutes: 60,
	load: null,
	emphasis: null,
	shape: null,
	effortSeconds: null,
	efforts: null,
	outline: null,
	order,
	own: false,
	...values
});

const items = [
	item({ name: '20 min test', emphasis: 'test', minutes: 50 }),
	item({ name: 'Ramp test', emphasis: 'test', minutes: 35 }),
	item({
		name: '3 × 12 min',
		emphasis: 'threshold',
		efforts: 3,
		effortSeconds: 720,
		shape: 'long'
	}),
	item({ name: '6 × 40 s', emphasis: 'vo2', efforts: 6, effortSeconds: 40, minutes: 45 }),
	item({
		name: '30/15 s',
		emphasis: 'vo2',
		shape: 'burst',
		effortSeconds: 30,
		efforts: 20,
		minutes: 50
	}),
	item({
		name: 'Micro',
		emphasis: 'anaerobic',
		shape: 'burst',
		effortSeconds: 30,
		efforts: 9,
		outline: '9(30@150 15@50)'
	}),
	item({ name: 'Waves', emphasis: 'sweetspot', shape: 'wave', minutes: 75 }),
	item({ name: 'Steady tempo', emphasis: 'tempo', shape: 'steady', minutes: 90 }),
	item({ name: 'Steady spin', emphasis: 'recovery', shape: 'steady', minutes: 30 }),
	item({ name: 'Long road', emphasis: 'endurance', shape: 'steady', minutes: 150 }),
	item({ name: 'Up and down', emphasis: 'threshold', shape: 'ladder', minutes: 65 })
];
const names = (typed: string) =>
	searchLibrary(items, typed)
		.hits.map(({ name }) => name)
		.sort();
const labels = (typed: string) => searchLibrary(items, typed).terms.map(({ label }) => label);

describe('searchLibrary', () => {
	it.each([
		['20 min test', ['20 min test']],
		['ftp test', ['20 min test', 'Ramp test']],
		['3x12', ['3 × 12 min']],
		['3 x 12 min', ['3 × 12 min']],
		['6x40', ['6 × 40 s']],
		['6 x 40 sec', ['6 × 40 s']],
		['30/15', ['30/15 s', 'Micro']],
		['over-unders', ['Waves']],
		['sweet spot', ['Waves']],
		['recovery', ['Steady spin']],
		['easy', ['Long road', 'Steady spin']],
		['zone 2', ['Long road']],
		['tempo', ['Steady tempo']],
		['medium', ['Steady tempo']],
		['threshold', ['3 × 12 min', 'Up and down']],
		['vo2max', ['30/15 s', '6 × 40 s']],
		['sprints', ['Micro']],
		['hard', ['3 × 12 min', '30/15 s', '6 × 40 s', 'Up and down', 'Waves']],
		['steady', ['Steady spin', 'Steady tempo']],
		['ladder', ['Up and down']],
		['bursts', ['30/15 s', 'Micro']],
		['vo2 intervals', ['30/15 s', '6 × 40 s']],
		['road', ['Long road']]
	])('finds "%s"', (typed, found) => expect(names(typed)).toEqual(found));

	it.each([
		['under 40 min', ['Ramp test', 'Steady spin'], 'Under 40 min'],
		['less than 1 hour vo2', ['30/15 s', '6 × 40 s'], 'Under 1 h'],
		['over 2 hours', ['Long road'], 'Over 2 h'],
		['at least 90', ['Long road', 'Steady tempo'], 'Over 1 h 30'],
		['1:30', ['Steady tempo'], '1 h 30'],
		['1,5 h', ['Steady tempo'], '1 h 30'],
		['half an hour', ['Ramp test', 'Steady spin'], '30 min'],
		['an hour threshold', ['3 × 12 min', 'Up and down'], '1 h'],
		['90 min', ['Steady tempo'], '1 h 30'],
		['150', ['Long road'], '2 h 30']
	])('reads the time in "%s"', (typed, found, label) => {
		expect(names(typed)).toEqual(found);
		expect(labels(typed)).toContain(label);
	});

	it('finds a load within 5 points, however it is written, and never an unknown load', () => {
		const loads = [54, 55, 65, 66, null].map((load) => item({ name: `Load ${load}`, load }));
		for (const typed of ['load 60', 'tss 60', '60 load', '60 tss'])
			expect(searchLibrary(loads, typed).hits.map(({ load }) => load)).toEqual([55, 65]);
	});

	it('names every term in the order it was typed', () => {
		expect(labels('3 x 90 s vo2 for 45 min')).toEqual(['3 × 1:30', 'VO2 max', '45 min']);
		expect(labels('load 60')).toEqual(['Load 60']);
	});

	it('reports a word it does not know and searches on the others', () => {
		const result = searchLibrary(items, 'tempo zebra');
		expect(result.unknown).toEqual(['zebra']);
		expect(result.hits.map(({ name }) => name)).toEqual(['Steady tempo']);
		expect(searchLibrary(items, 'zebra').hits).toEqual([]);
	});

	it('lists own workouts first, then the nearest and plainest, without twins', () => {
		const own = item({ name: 'My tempo ride', own: true });
		const nearest = item({ name: 'A', emphasis: 'tempo', outline: '1@1' });
		const fussier = item({ name: 'B', emphasis: 'tempo', outline: '1@1 2@2 3@3' });
		const further = item({ name: 'C', emphasis: 'tempo', minutes: 65 });
		const twin = item({ name: 'A', emphasis: 'tempo', outline: '1@1' });
		const list = [further, fussier, nearest, twin, own];
		expect(searchLibrary(list, 'tempo').hits).toEqual([own, further, nearest, fussier]);
		expect(searchLibrary(list, 'tempo 60 min').hits).toEqual([own, nearest, fussier, further]);
	});
});

it('cuts a term out where it stands, leaving the same word elsewhere', () => {
	const typed = 'tempo or tempo';
	expect(withoutTerm(typed, { from: 9, text: 'tempo' }).trimEnd()).toBe('tempo or');
	expect(withoutTerm(typed, { from: 0, text: 'tempo' }).trimStart()).toBe('or tempo');
});

describe('the search in French and Dutch', () => {
	afterEach(() => setLocale('en'));
	it.each([
		['moins de 40 min', 'under 40 min'],
		['onder 40 min', 'under 40 min'],
		['1 heure facile', '1 hour easy'],
		['1 uur makkelijk', '1 hour easy'],
		['intervalles', 'intervals'],
		['intervallen', 'intervals'],
		['récupération', 'recovery'],
		['une sortie longue', 'long ride'],
		['een lange rit', 'long ride'],
		['zwaar', 'hard'],
		['difficile', 'hard'],
		['plus de 2 h', 'over 2 h']
	])('reads "%s" as "%s"', (typed, english) => {
		expect(searchLibrary(items, typed).unknown).toEqual([]);
		expect(names(typed)).toEqual(names(english));
	});
	it('names what it understood in the active language', () => {
		setLocale('fr');
		expect(labels('moins de 40 min facile')).toEqual(['Moins de 40 min', 'Facile']);
		setLocale('nl');
		expect(labels('20 min test')).toEqual(['Test van 20 min']);
	});
	it.each([
		[
			'fr',
			'plus de 2 h charge 80 régulier pyramide courts blocs',
			['Plus de 2 h', 'Charge 80', 'Régulier', 'Échelle', 'Efforts courts', 'Intervalles']
		],
		[
			'nl',
			'onder 2 u belasting 80 gelijkmatig piramide kort blokken',
			['Onder 2 u', 'Belasting 80', 'Gelijkmatig', 'Ladder', 'Korte stoten', 'Intervallen']
		]
	] as const)('writes every chip in %s', (locale, typed, chips) => {
		setLocale(locale);
		expect(labels(typed).sort()).toEqual([...chips].sort());
		expect(labels('20 min test')).toEqual([locale === 'fr' ? 'Test de 20 min' : 'Test van 20 min']);
	});
	it('says "at least" in Dutch', () => {
		setLocale('nl');
		expect(labels('boven 2 u')).toEqual(['Boven 2 u']);
	});
});
