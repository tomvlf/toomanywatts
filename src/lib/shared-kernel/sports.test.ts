// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import { getSport, offeredSports, registerSports, sportId, sportName, SPORTS } from './sports';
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

it('offers a sport the app cannot record only to somebody who does it', () => {
	const ids = (used: string[]) => offeredSports(used).map(({ id }) => id);
	expect(ids([])).toEqual(['ride', 'run']);
	expect(ids(['Swimming'])).toEqual(['ride', 'run', 'swim']);
	expect(ids(['yoga'])).toEqual(['ride', 'run']);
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
