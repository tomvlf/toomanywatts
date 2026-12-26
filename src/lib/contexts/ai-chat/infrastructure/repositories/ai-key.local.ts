// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the key in this browser only. It is never part of a backup.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredAiConnection } from '../../domain/model';
import type { AiKeyStore } from '../../domain/ports';

/**
 * The localStorage key of the AI connection. Outside IndexedDB, so never in a backup;
 * the local erase clears it.
 */
export const AI_CONNECTION_KEY = 'tmw.ai.mistral.connection';
/** The three things this file needs from the browser's storage. */
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reading the browser property can throw (blocked storage), so resolve it per call. */
const browserStorage = (): Storage | undefined => globalThis.localStorage;

/** Whether a value is a text that is not empty. */
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
/** Whether a value is a real number, such as a moment. */
const time = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

/** Check what was stored; null when something is missing. */
function parseConnection(raw: unknown): StoredAiConnection | null {
	if (!raw || typeof raw !== 'object') return null;
	const row = raw as Record<string, unknown>;
	if (row.provider !== 'mistral' || !text(row.key) || !text(row.model) || !time(row.connectedAt))
		return null;
	return {
		provider: 'mistral',
		model: row.model,
		connectedAt: row.connectedAt,
		keyHint: text(row.keyHint) ? row.keyHint : row.key.slice(-4),
		key: row.key
	};
}

/**
 * The Mistral key and link in localStorage: outside IndexedDB, so never in a backup,
 * and cleared by the local erase. A malformed entry reads as not connected.
 */
export function localAiKeyStore(storage: () => Storage | undefined = browserStorage): AiKeyStore {
	/** Reads the stored key and model; null when there is none. */
	function read(): Result<StoredAiConnection | null> {
		try {
			const local = storage();
			if (!local) return err('AI settings are unavailable: no local storage.');
			const raw = local.getItem(AI_CONNECTION_KEY);
			if (raw === null) return ok(null);
			try {
				return ok(parseConnection(JSON.parse(raw)));
			} catch {
				// A corrupt entry counts as absent: the athlete reconnects instead of being stuck.
				return ok(null);
			}
		} catch (cause) {
			return err(`AI settings are unavailable: ${String(cause)}`);
		}
	}
	/** Stores the key and model; null removes them. */
	function write(value: StoredAiConnection | null): Result<void> {
		try {
			const local = storage();
			if (!local) return err('AI settings are unavailable: no local storage.');
			if (value === null) local.removeItem(AI_CONNECTION_KEY);
			else local.setItem(AI_CONNECTION_KEY, JSON.stringify(value));
			return ok(undefined);
		} catch (cause) {
			return err(`AI settings could not be saved: ${String(cause)}`);
		}
	}
	return {
		read,
		write: (connection) => write(connection),
		clear: () => write(null)
	};
}
