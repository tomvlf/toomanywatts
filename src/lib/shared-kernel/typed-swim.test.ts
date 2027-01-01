// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { isTypedSwimReplacement, typedSwimReplacements, withTypedAnswers } from './typed-swim';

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

describe('typedSwimReplacements', () => {
	it('pairs each watch swim with at most one typed swim, the closest in distance', () => {
		const near = typed({ summary: { distanceM: 2100 } });
		const far = typed({ summary: { distanceM: 2400 } });
		const first = watch({ summary: { distanceM: 2150 } });
		expect([...typedSwimReplacements([far, near], [first])]).toEqual([[first, near]]);
		const second = watch({ summary: { distanceM: 2120 } });
		expect([...typedSwimReplacements([near], [first, second])]).toEqual([[second, near]]);
	});

	it('keeps the answers of the athlete unless the watch swim has its own', () => {
		const answers = { planId: 'p', plannedSessionId: 's', sessionRpe: 6 };
		expect(withTypedAnswers<{ id: string; planId?: string }>({ id: 'w' }, answers)).toEqual({
			id: 'w',
			...answers
		});
		const own = { plannedSessionId: 'own', planId: 'q', sessionRpe: 3 };
		expect(withTypedAnswers(own, answers)).toEqual(own);
		expect(withTypedAnswers({}, { sessionRpe: 6 })).toEqual({ sessionRpe: 6 });
	});
});
