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

/**
 * OAuth endpoints, per the Intervals.icu OAuth documentation (forum thread 2759).
 * The token endpoint is called server-to-server by the optional same-origin exchange
 * route; the browser only ever talks to its own origin (see proposals/intervals-oauth-connect).
 */
export const INTERVALS_AUTHORIZE_URL = `${INTERVALS_ORIGIN}/oauth/authorize`;
/** The app's own callback route; must be registered exactly at Intervals.icu (no wildcards). */
export const OAUTH_CALLBACK_PATH = '/settings/intervals/callback';
/** The optional same-origin route that forwards the code exchange (absent = OAuth hidden). */
export const OAUTH_EXCHANGE_PATH = '/api/intervals-oauth/exchange';
/** The optional same-origin route that hands the browser the public client_id from Worker env. */
export const OAUTH_CONFIG_PATH = '/api/intervals-oauth/config';
/**
 * The scopes this app requests. Format per the authoritative OAuth doc (forum thread 2759,
 * first post): comma-separated, one variant per scope, and WRITE implies READ — so
 * ACTIVITY:WRITE covers both importing and uploading, and CALENDAR:WRITE covers both reading
 * the calendar and pushing the coach's plan to it (SyncPlanToIntervals). CHATS and LIBRARY are
 * not needed. Owner decision 2026-12-28: CALENDAR:WRITE replaces CALENDAR:READ so OAuth
 * connections can sync the plan too.
 */
export const OAUTH_SCOPES = 'ACTIVITY:WRITE,WELLNESS:READ,CALENDAR:WRITE,SETTINGS:READ';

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

/**
 * How this browser proves who it is to Intervals.icu: a pasted personal API key
 * (Basic auth) or an OAuth access token from the connect flow (Bearer auth).
 * Only the gateway reads the secret part; everything else sees `keyHint`.
 */
export type StoredCredential = Readonly<
	| { kind: 'apiKey'; key: string }
	| { kind: 'oauth'; accessToken: string }
>;

/** The secret part of a credential; never shown, logged or put in a URL. */
export const credentialSecret = (credential: StoredCredential): string =>
	credential.kind === 'apiKey' ? credential.key : credential.accessToken;

/** The stored link, credential included. Only the gateway reads the credential. */
export type StoredConnection = IntervalsConnection & Readonly<{ credential: StoredCredential }>;

/** The public OAuth client configuration, served by the optional route from Worker env. */
export type OAuthClientConfig = Readonly<{ clientId: string }>;

/** One PKCE pair plus the CSRF state, generated per connect attempt. */
export type OAuthPkcePair = Readonly<{ state: string; verifier: string; challenge: string }>;

/** A connect attempt in progress; kept in sessionStorage so it dies with the tab. */
export type PendingOAuth = Readonly<{
	state: string;
	verifier: string;
	/** Byte-identical to the redirect_uri sent to the authorize endpoint. */
	redirectUri: string;
	createdAt: number;
}>;

/** What the token exchange returns; the use case only needs the access token. */
export type OAuthTokenResponse = Readonly<{ accessToken: string }>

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

/** The last four characters of a credential's secret part, for display only. */
export const credentialHint = (credential: StoredCredential): string =>
	keyHint(credentialSecret(credential));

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
