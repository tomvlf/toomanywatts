// SPDX-License-Identifier: Apache-2.0
import type { Day } from './history';
import { addDays } from './history';

/**
 * Background sync with Intervals.icu. A saved key is the athlete's consent to sync both ways
 * (AGENTS.md rule 3): new activities and planned workouts, thresholds and weight come in, and
 * activities recorded here since the key was saved go out. Never during a ride.
 */

/** At most one sync per hour while the app is open; coming back online or connecting syncs now. */
export const SYNC_INTERVAL_MS = 3_600_000;
/** Without an earlier import, the first background sync looks back this many days. */
export const FIRST_SYNC_DAYS = 7;
/** After a failed run (offline, rate limit), the next trigger may retry after this long. */
export const RETRY_AFTER_MS = 300_000;
/** The gateway's message for a refused key (HTTP 401/403); a refused key stops the sync. */
export const KEY_REFUSED =
	'Intervals.icu refused the API key. Check it in Settings there, then connect again.';

/** The last background sync, beside the link in localStorage. */
export type SyncStatus = Readonly<{
	/** The account that was synced. */
	athleteId: string;
	/** When the last run started. */
	lastRunAt: number;
	/** When a run last reached its end; null before the first. */
	lastOkAt: number | null;
	/** Why the last run stopped, or which activities it could not sync; null when all went well. */
	lastError: string | null;
	/** Set when Intervals.icu refused the key: no more syncs until the athlete connects again. */
	refused: boolean;
	/** When a budget deferral ends (next local midnight); absent or null when none is active. */
	deferredUntil?: number | null;
}>;

/** What one background sync did. */
export type SyncOutcome = Readonly<{
	/** Activities that came in. */
	imported: number;
	/** Activities that went out. */
	uploaded: number;
	/** Planned workouts in the copy. */
	plannedWorkouts: number;
	/** Calendar events the coach's plan push created or updated. */
	planPushed: number;
	/** Stale marked events the plan push deleted. */
	planDeleted: number;
}>;

/**
 * Whether a background sync may start now: connected, not refused since this connection,
 * and the last run at least SYNC_INTERVAL_MS ago (RETRY_AFTER_MS after a failure) unless
 * `force` asks for it now.
 */
export function syncDue(
	status: SyncStatus | null,
	athleteId: string,
	connectedAt: number,
	now: number,
	force: boolean
): boolean {
	const own = status?.athleteId === athleteId ? status : null;
	// A refusal recorded before this connection belongs to an older key.
	if (own?.refused && own.lastRunAt >= connectedAt) return false;
	// A budget deferral suppresses background runs until next local midnight. A forced run
	// still goes, and the gateway refuses its requests without network I/O.
	if (!force && own?.deferredUntil && now < own.deferredUntil) return false;
	if (force || !own || own.lastRunAt < connectedAt) return true;
	const stopped = own.lastError !== null && (own.lastOkAt ?? 0) < own.lastRunAt;
	return now - own.lastRunAt >= (stopped ? RETRY_AFTER_MS : SYNC_INTERVAL_MS);
}

/** The first day a background import asks for when none ran before: the last week. */
export const firstSyncDay = (today: Day): Day => addDays(today, -(FIRST_SYNC_DAYS - 1));

/** The start of the next local day; a budget deferral lasts until then. */
export function nextLocalDayStart(at: number): number {
	const date = new Date(at);
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}
