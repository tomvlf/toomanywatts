// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import {
	getSport,
	hasNoun,
	measuredInWatts,
	offeredSports,
	paceShownOver,
	registerSports,
	sportId,
	sportName,
	sportNoun,
	SPORTS
} from './sports';
import { formatPace } from './units';
import { pace } from './value-objects';

it('defaults only missing sport and recognizes legacy workout labels', () => {
	expect(getSport(sportId())).toEqual(getSport('ride'));
	expect(getSport('Ride')).toMatchObject({ ok: true, value: { unit: 'watts' } });
	expect(getSport('Run')).toMatchObject({ ok: true, value: { id: 'run', unit: 'pace' } });
	for (const id of ['', 'future', 'constructor', '__proto__']) {
		expect(sportId(id)).toBe(id);
		expect(getSport(id).ok).toBe(false);
	}
});

it('composes isolated descriptors that survive worker transfer', () => {
	const hike = { ...SPORTS.run, id: 'hike', label: 'Hike', indoorControl: [] };
	const added = registerSports(hike);
	expect(added.ok && getSport('hike', structuredClone(added.value))).toEqual({
		ok: true,
		value: hike
	});
	expect(getSport('hike').ok).toBe(false);
	expect(registerSports(hike, hike).ok).toBe(false);
	expect(registerSports({ ...hike, id: 'Run' }).ok).toBe(false);
	expect(registerSports({ ...hike, autoPauseSpeed: NaN }).ok).toBe(false);
});

it('offers swimming and rowing only to somebody who does them', () => {
	const ids = (used: string[]) => offeredSports(used).map(({ id }) => id);
	expect(ids([])).toEqual(['ride', 'run']);
	expect(ids(['Swimming'])).toEqual(['ride', 'run', 'swim']);
	expect(ids(['Rowing'])).toEqual(['ride', 'run', 'row']);
	expect(ids(['yoga'])).toEqual(['ride', 'run']);
});

it('measures rowing in watts and writes its speed as a split per 500 m', () => {
	expect(Object.values(SPORTS).map(paceShownOver)).toEqual([null, 1000, 100, 500]);
	expect(['ride', 'run', 'swim', 'row', 'future'].map((id) => measuredInWatts(id))).toEqual([
		true,
		false,
		false,
		true,
		false
	]);
	// Nothing on a rowing machine is steered, and both the machine and the boat can be recorded.
	expect(SPORTS.row).toMatchObject({ indoorControl: [], level: true, records: true });
});

it('has a word for one and for more of every built-in sport', () => {
	expect(Object.keys(SPORTS).every(hasNoun)).toBe(true);
	expect(hasNoun('future')).toBe(false);
	expect([1, 2].map((count) => sportNoun('row', 'Row', count, 'en'))).toEqual(['row', 'rows']);
});

it('formats positive pace with minute carry, not zero-filled gaps', () => {
	for (const value of [0, -1, Infinity, NaN]) expect(pace(value).ok).toBe(false);
	expect(pace(300)).toEqual({ ok: true, value: 300 });
	expect(formatPace(299.8)).toBe('5:00 min/km');
	expect(formatPace(null)).toBe('--');
});

describe('sport names in other locales', () => {
	afterEach(() => setLocale('en'));

	it('speaks French and Dutch, keeps custom labels and English after switching back', () => {
		setLocale('fr');
		expect(sportName('ride', 'Ride')).toBe('Vélo');
		expect(sportName('run', 'Run')).toBe('Course à pied');
		expect(sportName('skating', 'Skating')).toBe('Skating');
		setLocale('nl');
		expect(sportName('ride', 'Ride')).toBe('Fietsrit');
		setLocale('en');
		expect(sportName('ride', 'Ride')).toBe('Ride');
	});
});
