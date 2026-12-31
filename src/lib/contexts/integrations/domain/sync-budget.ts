// SPDX-License-Identifier: Apache-2.0
/**
 * @file The OAuth daily request budget (owner decision D6, phase 2b). Intervals.icu limits an
 * OAuth client app per day rather than per pasted key, so background sync must spend its
 * requests from one budget that resets each local day.
 *
 * Owner decision D7 (2026-12-31, revised the same day): a catch-up import may surpass the
 * daily budget until a run has explicitly reached today (`ImportState.initial = false`).
 * States saved before D7 carry no field and count as still catching up, so an import that
 * was already running when D7 shipped resumes at full speed without reconnecting; the first
 * run that reaches today writes false and every request is budgeted again from then on.
 * Exempt requests still answer to the server's own limits (429, Retry-After), which are
 * reported honestly.
 */

import type { Day, ImportState } from './history';

/** Requests one OAuth connection may make per local day; documented defaults apply until the
 * owner shares the Manage App page limits (README §2c). Raised from 80 to 1000 on
 * 2026-12-31 (owner decision): the documented server-side minimum for an OAuth app is
 * 5000 requests/day pooled per app, so 1000 stays well under it while letting a
 * catch-up import and an always-open app sync without stalling. */
export const DAILY_OAUTH_REQUEST_BUDGET = 1000;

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
 * Whether this athlete's import may surpass the daily budget (owner decision D7): only while
 * it is still catching up — `initial` is absent (a state saved before D7) or true, and becomes
 * false once a run has reached today. Another athlete's state, a finished import, or no state
 * at all changes nothing.
 */
export const initialImportMaySurpass = (state: ImportState | null, athleteId: string): boolean =>
	state?.athleteId === athleteId && state.initial !== false;
