// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isActivityKind, kindLabel } from './activity-kind';

it('names a kind for its sport, and falls back to the sport label', () => {
	expect(kindLabel('ride', 'mtb', 'Ride')).toBe('Mountain bike ride');
	expect(kindLabel('run', 'indoor', 'Run')).toBe('Indoor run');
	expect(kindLabel('ride', null, 'Ride')).toBe('Ride');
	expect(kindLabel('rowing', 'indoor', 'rowing')).toBe('rowing');
});

it('accepts only known kinds from storage', () => {
	expect(isActivityKind('gravel')).toBe(true);
	expect(isActivityKind('swim')).toBe(false);
	expect(isActivityKind(undefined)).toBe(false);
});
