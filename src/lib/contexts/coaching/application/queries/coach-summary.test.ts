// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { daysUntil } from './coach-summary';

it('counts whole UTC days to the goal, negative once it has passed', () => {
	expect(daysUntil('2027-03-01', '2027-02-26')).toBe(3);
	expect(daysUntil('2027-03-01', '2027-03-01')).toBe(0);
	expect(daysUntil('2027-03-01', '2027-03-03')).toBe(-2);
});
