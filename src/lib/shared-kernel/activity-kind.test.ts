// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import { isActivityKind, kindLabel } from './activity-kind';

it('names a kind for its sport, and falls back to the sport label', () => {
	expect(kindLabel('ride', 'mtb', 'Ride')).toBe('Mountain bike ride');
	expect(kindLabel('run', 'indoor', 'Run')).toBe('Indoor run');
	expect(kindLabel('ride', null, 'Ride')).toBe('Ride');
	expect(kindLabel('swim', 'pool', 'Swim')).toBe('Pool swim');
	expect(kindLabel('swim', 'open-water', 'Swim')).toBe('Open-water swim');
	expect(kindLabel('swim', 'on-water', 'Swim')).toBe('Swim');
	expect(kindLabel('ride', 'pool', 'Ride')).toBe('Ride');
	expect(kindLabel('row', 'indoor', 'Row')).toBe('Indoor row');
	expect(kindLabel('row', 'on-water', 'Row')).toBe('Row on the water');
	expect(kindLabel('row', 'pool', 'Row')).toBe('Row');
	expect(kindLabel('rowing', 'indoor', 'rowing')).toBe('rowing');
});

it('accepts only known kinds from storage', () => {
	expect(isActivityKind('gravel')).toBe(true);
	expect(isActivityKind('swim')).toBe(false);
	expect(isActivityKind(undefined)).toBe(false);
});

describe('kind labels in other locales', () => {
	afterEach(() => setLocale('en'));

	it('speaks French and Dutch, and keeps English after switching back', () => {
		setLocale('fr');
		expect(kindLabel('ride', 'mtb', 'Vélo')).toBe('Sortie VTT');
		expect(kindLabel('run', 'indoor', 'Course à pied')).toBe('Course sur tapis');
		expect(kindLabel('ride', null, 'Vélo')).toBe('Vélo');
		setLocale('nl');
		expect(kindLabel('ride', 'gravel', 'Fietsrit')).toBe('Gravelrit');
		expect(kindLabel('run', 'trail', 'Loop')).toBe('Trailrun');
		setLocale('en');
		expect(kindLabel('ride', 'mtb', 'Ride')).toBe('Mountain bike ride');
	});
});
