// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	applyServerRemaining,
	budgetAllows,
	budgetFor,
	DAILY_OAUTH_REQUEST_BUDGET,
	initialImportMaySurpass,
	initialSyncBudget,
	spendRequest
} from './sync-budget';

it('starts each local day with a full budget', () => {
	expect(initialSyncBudget('2026-12-29')).toEqual({
		day: '2026-12-29',
		remaining: DAILY_OAUTH_REQUEST_BUDGET
	});
	// A stored budget from another day, or none at all, starts fresh.
	expect(budgetFor(null, '2026-12-29')).toEqual(initialSyncBudget('2026-12-29'));
	expect(budgetFor(initialSyncBudget('2026-12-28'), '2026-12-29')).toEqual(
		initialSyncBudget('2026-12-29')
	);
	expect(budgetFor(initialSyncBudget('2026-12-29'), '2026-12-29')).toEqual(
		initialSyncBudget('2026-12-29')
	);
});

it('spends one request per call and stops at zero', () => {
	let budget = initialSyncBudget('2026-12-29');
	expect(budgetAllows(budget)).toBe(true);
	budget = spendRequest(budget);
	expect(budget.remaining).toBe(DAILY_OAUTH_REQUEST_BUDGET - 1);
	const nearlyEmpty = { ...budget, remaining: 1 };
	expect(budgetAllows(nearlyEmpty)).toBe(true);
	const empty = spendRequest(nearlyEmpty);
	expect(empty.remaining).toBe(0);
	expect(budgetAllows(empty)).toBe(false);
	expect(spendRequest(empty).remaining).toBe(0);
});

it('lets the server header only lower the local remaining', () => {
	const budget = { day: '2026-12-29' as const, remaining: 40 };
	expect(applyServerRemaining(budget, null)).toEqual(budget);
	expect(applyServerRemaining(budget, '79')).toEqual(budget); // a higher bucket changes nothing
	expect(applyServerRemaining(budget, '12').remaining).toBe(12);
	expect(applyServerRemaining(budget, '0').remaining).toBe(0);
	expect(applyServerRemaining(budget, 'not-a-number')).toEqual(budget);
	expect(applyServerRemaining(budget, '-3')).toEqual(budget);
	expect(applyServerRemaining(budget, '7.9').remaining).toBe(7);
});

it('lets a catch-up surpass the daily budget until a run has reached today (D7)', () => {
	const seeded = {
		athleteId: 'i1',
		from: '2024-03-05',
		next: '2024-03-05',
		seen: [],
		initial: true
	};
	expect(initialImportMaySurpass(seeded, 'i1')).toBe(true);
	// Another athlete's catch-up exempts nothing here.
	expect(initialImportMaySurpass(seeded, 'i2')).toBe(false);
	// A catch-up that reached today is over: the run wrote false.
	expect(initialImportMaySurpass({ ...seeded, initial: false }, 'i1')).toBe(false);
	// States saved before D7 carry no field and count as still catching up; the first run
	// that reaches today clears them, so an import already running when D7 shipped resumes
	// at full speed without reconnecting.
	expect(
		initialImportMaySurpass(
			{ athleteId: 'i1', from: '2024-03-05', next: '2025-06-01', seen: ['a', 'b'] },
			'i1'
		)
	).toBe(true);
	expect(initialImportMaySurpass(null, 'i1')).toBe(false);
});
