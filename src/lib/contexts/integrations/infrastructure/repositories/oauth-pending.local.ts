// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers one OAuth connect attempt in sessionStorage, so the PKCE verifier dies
 * with the tab and never reaches localStorage, IndexedDB or a backup. A damaged entry
 * reads as no attempt: the athlete simply starts again from Settings.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { PendingOAuth } from '../../domain/model';
import type { PendingOAuthStore } from '../../domain/ports';

/** The sessionStorage key of the attempt in progress; outside backups; dies with the tab. */
export const PENDING_OAUTH_KEY = 'tmw.intervals.oauth-pending';

/** The one browser property this file needs; reading it can throw (blocked storage). */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.sessionStorage;

/** Whether a value is a text that is not empty. */
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Check the saved attempt; null when something is missing or damaged. */
function parsePending(raw: unknown): PendingOAuth | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (
		!text(row.state) ||
		!text(row.verifier) ||
		!text(row.redirectUri) ||
		typeof row.createdAt !== 'number' ||
		!Number.isFinite(row.createdAt)
	)
		return null;
	return {
		state: row.state,
		verifier: row.verifier,
		redirectUri: row.redirectUri,
		createdAt: row.createdAt
	};
}

/** The sessionStorage-backed attempt store; a blocked storage reports an error, not a fake attempt. */
export function localPendingOAuthStore(
	storage: () => Storage | undefined = browserStorage
): PendingOAuthStore {
	/** The storage or an honest error; never a faked attempt. */
	function readRaw(): Result<Storage> {
		try {
			const local = storage();
			if (!local) return err('OAuth sign-in is unavailable: no session storage.');
			return ok(local);
		} catch (cause) {
			return err(`OAuth sign-in is unavailable: ${String(cause)}`);
		}
	}
	return {
		/** The attempt in progress; a damaged entry reads as none. */
		read(): Result<PendingOAuth | null> {
			const local = readRaw();
			if (!local.ok) return local;
			try {
				const raw = local.value.getItem(PENDING_OAUTH_KEY);
				return ok(raw === null ? null : parsePending(JSON.parse(raw)));
			} catch (cause) {
				if (cause instanceof SyntaxError) return ok(null);
				return err(`OAuth sign-in is unavailable: ${String(cause)}`);
			}
		},
		/** Remember an attempt. */
		write(pending: PendingOAuth): Result<void> {
			const local = readRaw();
			if (!local.ok) return local;
			try {
				local.value.setItem(PENDING_OAUTH_KEY, JSON.stringify(pending));
				return ok(undefined);
			} catch (cause) {
				return err(`The sign-in attempt could not be saved: ${String(cause)}`);
			}
		},
		/** Forget the attempt. */
		clear(): Result<void> {
			const local = readRaw();
			if (!local.ok) return local;
			try {
				local.value.removeItem(PENDING_OAUTH_KEY);
				return ok(undefined);
			} catch (cause) {
				return err(`The sign-in attempt could not be cleared: ${String(cause)}`);
			}
		}
	};
}
