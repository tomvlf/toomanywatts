// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the app knows about the athlete's account at Intervals.icu.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';

/**
 * The only origin this context contacts. The production CSP (`scripts/finalize.mjs`) admits it
 * in `connect-src`, and `tests/agentic/csp.test.ts` keeps the two in step.
 */
export const INTERVALS_ORIGIN = 'https://intervals.icu';
/** The base URL of the Intervals.icu API. */
export const INTERVALS_API = `${INTERVALS_ORIGIN}/api/v1`;

/** Prefix of every external ID this app gives Intervals.icu, so a re-upload never duplicates. */
export const EXTERNAL_ID_PREFIX = 'toomanywatts:';

/** Stable Intervals.icu external ID for one local activity. */
export const externalId = (activityId: ID): string => `${EXTERNAL_ID_PREFIX}${activityId}`;

/** The local activity ID behind an external ID this app gave, or null for any other source. */
export function localActivityId(external: string | null | undefined): ID | null {
	if (!external?.startsWith(EXTERNAL_ID_PREFIX)) return null;
	const id = external.slice(EXTERNAL_ID_PREFIX.length);
	return id ? id : null;
}

/** The athlete a key belongs to, as Intervals.icu reports it. */
export type IntervalsAthlete = Readonly<{ id: string; name: string | null }>;

/** What the app may show about the link: never the key itself. */
export type IntervalsConnection = Readonly<{
	/** The account's number there. */
	athleteId: string;
	/** The athlete's name there; null when it has none. */
	athleteName: string | null;
	/** When the key was saved, in Unix milliseconds. */
	connectedAt: number;
	/** The key's last four characters, so the athlete can tell keys apart. */
	keyHint: string;
}>;

/** The stored link, key included. Only the gateway reads `key`. */
export type StoredConnection = IntervalsConnection & Readonly<{ key: string }>;

/** Intervals.icu keys are short tokens; refuse anything that cannot be one before sending it. */
export function parseApiKey(raw: string): Result<string> {
	const key = raw.trim();
	if (!key) return err('Enter your Intervals.icu API key.');
	if (key.length > 200 || !/^[\x21-\x7e]+$/.test(key))
		return err('That does not look like an Intervals.icu API key: copy it from Settings there.');
	return ok(key);
}

/** The last four characters of an API key: enough to recognise it, never the key itself. */
export const keyHint = (key: string): string => key.slice(-4);

/** One local activity this browser uploaded, for the athlete the upload went to. */
export type UploadRecord = Readonly<{
	/** The activity on this device. */
	activityId: ID;
	/** The account it was sent to. */
	athleteId: string;
	/** Null when Intervals.icu reported the file as one it already had. */
	remoteId: string | null;
	/** When, in Unix milliseconds. */
	uploadedAt: number;
}>;
