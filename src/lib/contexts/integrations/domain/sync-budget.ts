// SPDX-License-Identifier: Apache-2.0
/**
 * @file The OAuth daily request budget (owner decision D6, phase 2b). Intervals.icu limits an
 * OAuth client app per day rather than per pasted key, so background sync must spend its
 * requests from one budget that resets each local day.
 *
 * Owner decision D7 (2026-12-31) revises D6 for one case: the initial full history import
 * after an OAuth connect may surpass the daily budget, so connecting pulls the whole history
 * instead of crawling at 80 requests a day. Only that catch-up is exempt — once a run reaches
 * today, every request spends from the budget again. Exempt requests still answer to the
 * server's own limits (429, Retry-After), which are reported honestly.
 */

import type { Day, ImportState } from './history';

/** Requests one OAuth connection may make per local day; documented defaults apply until the
 * owner shares the Manage App page limits (README §2c). */
export const DAILY_OAUTH_REQUEST_BUDGET = 80;

/** The athlete-facing message when the daily OAuth budget is exhausted; the sync status shows
 * it verbatim, so it never contains a credential or an upstream reply. */
export const SYNC_BUDGET_EXHAUSTED =
	"Intervals.icu's daily request budget for this app is used up. Sync resumes tomorrow.";

/** The requests left of one local day's OAuth budget. */
export type SyncBudget = Readonly<{ day: Day; remaining: number }>;

/** A fresh budget for one local day. */
export const initialSyncBudget = (today: Day): SyncBudget => ({
	day: today,
	remaining: DAILY_OAUTH_REQUEST_BUDGET
});

/** The budget for `today`: a stored budget from another day starts fresh. The store has already
 * validated the shape; only the day decides whether it still applies. */
export function budgetFor(stored: SyncBudget | null, today: Day): SyncBudget {
	return stored && stored.day === today ? stored : initialSyncBudget(today);
}

/** Whether another request may go out under this budget. */
export const budgetAllows = (budget: SyncBudget): boolean => budget.remaining > 0;

/** Spend one request; the count never goes below zero. */
export const spendRequest = (budget: SyncBudget): SyncBudget => ({
	...budget,
	remaining: Math.max(0, budget.remaining - 1)
});

/**
 * Reconcile with the server's `X-RateLimit-Remaining` header. The header can describe a
 * different bucket than the local day budget, so it can only lower the local remaining, never
 * raise it; a missing or invalid header changes nothing.
 */
export function applyServerRemaining(budget: SyncBudget, header: string | null): SyncBudget {
	if (header === null) return budget;
	const server = Number(header);
	if (!Number.isFinite(server) || server < 0) return budget;
	return { ...budget, remaining: Math.min(budget.remaining, Math.floor(server)) };
}

/**
 * Whether this athlete's initial full history import may surpass the daily budget (owner
 * decision D7): only while the first import after an OAuth connect is still catching up —
 * seeded at the oldest activity day and not yet reached today. Another athlete's state,
 * a finished catch-up, or an import that never was initial changes nothing.
 */
export const initialImportMaySurpass = (state: ImportState | null, athleteId: string): boolean =>
	state?.athleteId === athleteId && state.initial === true;
