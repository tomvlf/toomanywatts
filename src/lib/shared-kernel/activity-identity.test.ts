// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { activityIdentities, activityIdentity } from './activity-identity';

it('is the second of the start with the sport, whatever the milliseconds', () => {
	expect(activityIdentity(5_999, 'ride')).toBe('5:ride');
	expect(activityIdentity(5_000, 'run')).toBe('5:run');
});
it('also knows the activity one second earlier or later, and no further', () => {
	expect(activityIdentities(5_400, 'ride')).toEqual(['5:ride', '4:ride', '6:ride']);
});
