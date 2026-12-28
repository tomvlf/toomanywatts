// SPDX-License-Identifier: Apache-2.0
/**
 * @file Talks to the optional same-origin OAuth routes (`/api/intervals-oauth/*`). The
 * browser never calls the Intervals.icu token endpoint directly: the route forwards the
 * exchange server-to-server. When the deployment has no route, every call answers null or
 * a distinct "not configured" error so the UI can hide the OAuth button and keep BYOK.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	OAUTH_CONFIG_PATH,
	OAUTH_EXCHANGE_PATH,
	type OAuthClientConfig,
	type OAuthTokenResponse
} from '../../domain/model';
import type { OAuthConfigSource, OAuthExchange } from '../../domain/ports';

/** A reply slower than this counts as unreachable rather than leaving the page waiting. */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Sends a request and waits for the answer. */
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** The network calls the gateway makes, replaceable in tests. */
export type OAuthRouteDeps = Readonly<{ fetch: Fetch; online: () => boolean }>;

/** The real browser. Tests use a stand-in. */
const browser: OAuthRouteDeps = {
	fetch: (url, init) => globalThis.fetch(url, init),
	online: () => globalThis.navigator?.onLine !== false
};

/** The error the UI recognizes as "this deployment has no OAuth route". */
export const OAUTH_NOT_CONFIGURED = 'OAuth sign-in is not configured on this deployment.';

/** One same-origin request with the app's usual hardening; null when there is no route. */
async function call(
	deps: OAuthRouteDeps,
	path: string,
	init: RequestInit
): Promise<Result<Response | null>> {
	if (!deps.online()) return err('OAuth sign-in needs a connection to the internet.');
	let response: Response;
	try {
		response = await deps.fetch(path, {
			...init,
			headers: { Accept: 'application/json', ...init.headers },
			credentials: 'omit',
			redirect: 'error',
			cache: 'no-store',
			referrerPolicy: 'no-referrer',
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		});
	} catch (cause) {
		if (cause instanceof DOMException && cause.name === 'TimeoutError')
			return err('The OAuth route did not answer in time. Try again later.');
		return err('Cannot reach the OAuth route. Check the connection and try again.');
	}
	// A static-only deployment answers 404 for the route: OAuth is simply absent there.
	if (response.status === 404) return ok(null);
	if (!response.ok) return err(`The OAuth route answered with an error (HTTP ${response.status}).`);
	return ok(response);
}

/** Reads a JSON reply; a body that is not JSON is reported, not treated as empty. */
async function json(response: Response): Promise<Result<unknown>> {
	try {
		return ok(await response.json());
	} catch {
		return err('The OAuth route sent a reply this app cannot read.');
	}
}

/** The production OAuthExchange and OAuthConfigSource, both against the same-origin routes. */
export function oauthRouteGateway(deps: OAuthRouteDeps = browser): OAuthExchange & OAuthConfigSource {
	return {
		/** The public client configuration; null when the deployment has no OAuth route. */
		async read(): Promise<Result<OAuthClientConfig | null>> {
			const response = await call(deps, OAUTH_CONFIG_PATH, { method: 'GET' });
			if (!response.ok) return response;
			if (response.value === null) return ok(null);
			const body = await json(response.value);
			if (!body.ok) return body;
			const row = body.value as Record<string, unknown>;
			if (!row || typeof row.clientId !== 'string' || !/^\d+$/.test(row.clientId))
				return ok(null);
			return ok({ clientId: row.clientId });
		},
		/** Exchanges the code for a token through the same-origin route. */
		async exchange(input): Promise<Result<OAuthTokenResponse>> {
			const response = await call(deps, OAUTH_EXCHANGE_PATH, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					code: input.code,
					code_verifier: input.verifier,
					redirect_uri: input.redirectUri,
					client_id: input.clientId
				})
			});
			if (!response.ok) return response;
			if (response.value === null) return err(OAUTH_NOT_CONFIGURED);
			const body = await json(response.value);
			if (!body.ok) return body;
			const row = body.value as Record<string, unknown>;
			// The upstream field names are confirmed in phase 0 step 3; accept the common ones.
			const token =
				(typeof row.access_token === 'string' && row.access_token) ||
				(typeof row.accessToken === 'string' && row.accessToken) ||
				null;
			if (!token) return err('The OAuth route sent no access token. Start again from Settings.');
			return ok({ accessToken: token });
		}
	};
}
