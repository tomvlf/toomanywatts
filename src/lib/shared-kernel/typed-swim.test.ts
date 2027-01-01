// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { isTypedSwimReplacement } from './typed-swim';

type Row = Parameters<typeof isTypedSwimReplacement>[0];
const at = (day: number, hour = 8) => new Date(2027, 0, day, hour).getTime();
const typed = (overrides: Partial<Row> = {}): Row => ({
	typed: true as const,
	sport: 'swim',
	recordedAt: at(1),
	summary: { distanceM: 2000 },
	...overrides
});
const watch = (overrides: Partial<Row> = {}): Row => ({
	sport: 'swim',
	recordedAt: at(1, 9),
	summary: { distanceM: 2200 },
	...overrides
});

describe('isTypedSwimReplacement', () => {
	it('matches the same sport and local day within twenty percent of the typed distance', () => {
		expect(isTypedSwimReplacement(typed(), watch())).toBe(true);
		expect(isTypedSwimReplacement(typed(), watch({ summary: { distanceM: 2400 } }))).toBe(true);
		expect(isTypedSwimReplacement(typed(), watch({ summary: { distanceM: 2400.1 } }))).toBe(false);
		expect(isTypedSwimReplacement(typed(), watch({ summary: { distanceM: 1600 } }))).toBe(true);
	});

	it('leaves other days, sports, missing distances and ordinary duplicates alone', () => {
		expect(isTypedSwimReplacement(typed(), watch({ recordedAt: at(2) }))).toBe(false);
		expect(isTypedSwimReplacement(typed(), watch({ sport: 'run' }))).toBe(false);
		expect(isTypedSwimReplacement(typed(), watch({ summary: { distanceM: null } }))).toBe(false);
		expect(isTypedSwimReplacement(typed({ typed: undefined }), watch())).toBe(false);
		expect(isTypedSwimReplacement(typed(), watch({ typed: true }))).toBe(false);
	});
});
