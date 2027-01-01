// SPDX-License-Identifier: Apache-2.0
/**
 * @file R1 proof (proposals/intervals-oauth-connect README §6): a credential never appears in
 * an error message, a request URL, a request body or a UI DTO. Every failure path of both
 * gateways and of the connect/disconnect use cases is driven with sentinel credentials, and
 * every error string and captured request is then checked for the sentinel. Upstream error
 * bodies that echo the credential back are part of the sweep: they must never be forwarded.
 */

import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, type Result } from '$lib/shared-kernel/types';
import {
	INTERVALS_API,
	OAUTH_CONFIG_PATH,
	OAUTH_EXCHANGE_PATH,
	type StoredConnection,
	type StoredCredential
} from './domain/model';
import {
	fixedOAuthPkce,
	memoryConnectionStore,
	memoryImportState,
	memoryOAuthConfigSource,
	memoryPendingOAuthStore
} from './domain/memory';
import { intervalsGateway, type HttpDeps } from './infrastructure/gateways/intervals.http';
import { oauthRouteGateway, type OAuthRouteDeps } from './infrastructure/gateways/oauth-route.http';
import {
	BeginOAuthConnect,
	CompleteOAuthConnect,
	ConnectIntervals,
	DisconnectIntervals
} from './application/use-cases/ConnectIntervals';

/** Sentinels: obvious fakes that must never survive into an error, URL, body or DTO. */
const API_KEY = 'TESTKEY-never-real-0123456789abcdef';
const TOKEN = 'test-token-never-real-0123456789abcdef';
const SECRETS = [API_KEY, TOKEN];

const apiKeyCredential: StoredCredential = { kind: 'apiKey', key: API_KEY };
const oauthCredential: StoredCredential = { kind: 'oauth', accessToken: TOKEN };
const connection = (credential: StoredCredential): StoredConnection => ({
	athleteId: 'i77',
	athleteName: 'Test Rider',
	connectedAt: 1,
	keyHint: 'cdef',
	credential
});

/** Every failure the sweep drove, labeled with its mode. */
const failures: { mode: string; error: string }[] = [];
/** Every request any scripted fetch saw. */
const calls: { url: string; init: RequestInit }[] = [];

/** Records a failure mode; throws when the path unexpectedly succeeded (no vacuous sweep). */
function record(mode: string, result: Result<unknown>): void {
	if (result.ok) throw new Error(`${mode}: expected a failure, got a success`);
	failures.push({ mode, error: result.error });
}

/** A fetch that answers by script and records every call. */
function scripted(
	handler: (url: string, init: RequestInit) => Response | Promise<Response>,
	online: () => boolean = () => true
): { deps: HttpDeps & OAuthRouteDeps } {
	const fetch = async (url: string, init: RequestInit) => {
		calls.push({ url, init });
		return handler(url, init);
	};
	// Retries wait no time here; the sweep only checks what failures say.
	return { deps: { fetch, online, sleep: () => Promise.resolve() } };
}

const http = (status: number, body = '', headers: Record<string, string> = {}) =>
	new Response(body, { status, headers });
const jsonResponse = (status: number, value: unknown) =>
	new Response(JSON.stringify(value), {
		status,
		headers: { 'content-type': 'application/json' }
	});
const timeout = () => {
	throw new DOMException('The operation timed out.', 'TimeoutError');
};
const networkError = () => {
	throw new TypeError('fetch failed');
};
const offline = () =>
	scripted(
		() => http(200),
		() => false
	);

/** Routes one scripted fetch by URL: config route, exchange route, then the Intervals.icu API. */
function dispatch(responses: {
	config?: () => Response;
	exchange?: () => Response;
	api?: () => Response;
}) {
	return scripted((url) => {
		if (url === OAUTH_CONFIG_PATH && responses.config) return responses.config();
		if (url === OAUTH_EXCHANGE_PATH && responses.exchange) return responses.exchange();
		if (url.startsWith(INTERVALS_API) && responses.api) return responses.api();
		throw new Error(`unexpected request: ${url}`);
	});
}

const pair = { state: 'state-1', verifier: 'verifier-1', challenge: 'challenge-1' };
const pending = {
	state: 'state-1',
	verifier: 'verifier-1',
	redirectUri: 'https://app.example/settings/intervals/callback',
	createdAt: 1
};

describe('intervals gateway failure paths', () => {
	it('never puts the credential in an error', async () => {
		const modes: [string, HttpDeps][] = [
			['offline', offline().deps],
			['network error', scripted(() => networkError()).deps],
			['timeout', scripted(() => timeout()).deps],
			['http 401', scripted(() => http(401)).deps],
			['http 403', scripted(() => http(403)).deps],
			['http 404', scripted(() => http(404)).deps],
			['http 429', scripted(() => http(429)).deps],
			['http 429 with Retry-After', scripted(() => http(429, '', { 'Retry-After': '120' })).deps],
			['http 500', scripted(() => http(500)).deps],
			['unreadable reply', scripted(() => http(200, 'not json')).deps],
			['unparseable athlete', scripted(() => jsonResponse(200, { id: null })).deps],
			// The upstream echoes the credential back in an error body; it must not be forwarded.
			['upstream echoes the token', scripted(() => http(500, `failure for ${TOKEN}`)).deps],
			['upstream echoes the key', scripted(() => jsonResponse(200, { error: API_KEY })).deps]
		];
		for (const [mode, deps] of modes) {
			const gateway = intervalsGateway(deps);
			record(`gateway athlete ${mode}`, await gateway.athlete(apiKeyCredential));
			record(`gateway athlete ${mode} (oauth)`, await gateway.athlete(oauthCredential));
		}
		// The revoke path passes the gateway error through to the use case.
		const revoke = intervalsGateway(scripted(() => http(500, `cannot revoke ${TOKEN}`)).deps);
		record('gateway revoke http 500', await revoke.revoke(connection(oauthCredential)));
	});
});

describe('oauth route failure paths', () => {
	it('never puts the credential in an error', async () => {
		const modes: [string, OAuthRouteDeps][] = [
			['offline', offline().deps],
			['network error', scripted(() => networkError()).deps],
			['timeout', scripted(() => timeout()).deps],
			['http 500', scripted(() => http(500)).deps],
			['http 500 echoing the token', scripted(() => http(500, `bad verifier for ${TOKEN}`)).deps],
			['unreadable reply', scripted(() => http(200, 'not json')).deps],
			['no token in reply', scripted(() => jsonResponse(200, {})).deps]
		];
		for (const [mode, deps] of modes) {
			const route = oauthRouteGateway(deps);
			record(
				`route exchange ${mode}`,
				await route.exchange({
					code: 'fake-code',
					verifier: 'verifier-1',
					redirectUri: pending.redirectUri,
					clientId: '42'
				})
			);
		}
		// A 404 means the deployment has no route: config reads null, exchange says so.
		const absent = oauthRouteGateway(scripted(() => http(404)).deps);
		expect(await absent.read()).toEqual({ ok: true, value: null });
		record(
			'route exchange absent',
			await absent.exchange({
				code: 'fake-code',
				verifier: 'verifier-1',
				redirectUri: pending.redirectUri,
				clientId: '42'
			})
		);
	});
});

describe('connect and disconnect use-case failure paths', () => {
	it('never puts the credential in an error or a DTO', async () => {
		// ConnectIntervals: refused while riding, malformed input, refused key, storage failure.
		const riding = ConnectIntervals({
			gateway: intervalsGateway(offline().deps),
			store: memoryConnectionStore(),
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => true
		});
		record('connect while riding', await riding(API_KEY));

		const malformed = ConnectIntervals({
			gateway: intervalsGateway(scripted(() => http(200)).deps),
			store: memoryConnectionStore(),
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => false
		});
		record('connect malformed key', await malformed(`bad key ${API_KEY}`));

		const refused = ConnectIntervals({
			gateway: intervalsGateway(scripted(() => http(401)).deps),
			store: memoryConnectionStore(),
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => false
		});
		record('connect refused key', await refused(API_KEY));
		record('connect refused token', await refused(TOKEN));

		const quota = ConnectIntervals({
			gateway: intervalsGateway(
				scripted(() => jsonResponse(200, { id: 'i77', name: 'Test Rider' })).deps
			),
			store: { ...memoryConnectionStore(), write: () => err('quota') },
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => false
		});
		record('connect storage failure', await quota(API_KEY));

		// BeginOAuthConnect: refused while riding, unconfigured, invalid client id.
		const beginDeps = {
			pending: memoryPendingOAuthStore(),
			pkce: fixedOAuthPkce(pair),
			clock: fixedClock(1)
		};
		record(
			'begin while riding',
			await BeginOAuthConnect({
				...beginDeps,
				config: memoryOAuthConfigSource(),
				riding: () => true
			})('https://app.example')
		);
		record(
			'begin unconfigured',
			await BeginOAuthConnect({
				...beginDeps,
				config: memoryOAuthConfigSource(null),
				riding: () => false
			})('https://app.example')
		);
		record(
			'begin invalid client id',
			await BeginOAuthConnect({
				...beginDeps,
				config: memoryOAuthConfigSource({ clientId: 'not-a-number' }),
				riding: () => false
			})('https://app.example')
		);

		// CompleteOAuthConnect: no attempt, state mismatch, no code, unconfigured.
		const completeDeps = (
			overrides: {
				config?: ReturnType<typeof memoryOAuthConfigSource>;
				pending?: ReturnType<typeof memoryPendingOAuthStore>;
				exchange?: ReturnType<typeof oauthRouteGateway>;
				gateway?: ReturnType<typeof intervalsGateway>;
			} = {}
		) =>
			CompleteOAuthConnect({
				config: overrides.config ?? memoryOAuthConfigSource(),
				pending: overrides.pending ?? memoryPendingOAuthStore(pending),
				exchange: overrides.exchange ?? oauthRouteGateway(scripted(() => http(500)).deps),
				gateway: overrides.gateway ?? intervalsGateway(scripted(() => http(401)).deps),
				store: memoryConnectionStore(),
				state: memoryImportState(),
				bus: new EventBus(),
				clock: fixedClock(1),
				riding: () => false
			});
		record(
			'complete without attempt',
			await completeDeps({ pending: memoryPendingOAuthStore() })({
				code: 'fake-code',
				state: 'state-1'
			})
		);
		record(
			'complete state mismatch',
			await completeDeps()({ code: 'fake-code', state: 'other-state' })
		);
		record('complete without code', await completeDeps()({ code: '', state: 'state-1' }));
		record(
			'complete unconfigured',
			await completeDeps({ config: memoryOAuthConfigSource(null) })({
				code: 'fake-code',
				state: 'state-1'
			})
		);
		// The exchange route fails with a body that echoes the token back.
		record(
			'complete exchange failure echoing the token',
			await completeDeps({
				exchange: oauthRouteGateway(
					dispatch({ exchange: () => http(500, `bad grant for ${TOKEN}`) }).deps
				)
			})({ code: 'fake-code', state: 'state-1' })
		);
		// The exchange succeeds, then Intervals.icu refuses the token it just issued.
		record(
			'complete refused after exchange',
			await completeDeps({
				exchange: oauthRouteGateway(
					dispatch({ exchange: () => jsonResponse(200, { access_token: TOKEN }) }).deps
				),
				gateway: intervalsGateway(scripted(() => http(401)).deps)
			})({ code: 'fake-code', state: 'state-1' })
		);

		// DisconnectIntervals: the local clear always happens; a revoke failure is reported.
		const store = memoryConnectionStore(connection(oauthCredential));
		const disconnect = DisconnectIntervals({
			store,
			bus: new EventBus(),
			gateway: intervalsGateway(scripted(() => http(500, `cannot revoke ${TOKEN}`)).deps)
		});
		record('disconnect revoke failure', await disconnect());
		expect(store.read()).toEqual({ ok: true, value: null });

		// An API-key connection needs no revoke request at all.
		const apiKeyStore = memoryConnectionStore(connection(apiKeyCredential));
		const before = calls.length;
		const apiKeyDisconnect = DisconnectIntervals({
			store: apiKeyStore,
			bus: new EventBus(),
			gateway: intervalsGateway(scripted(() => http(500)).deps)
		});
		expect(await apiKeyDisconnect()).toEqual({ ok: true, value: undefined });
		expect(calls.length).toBe(before);
	});

	it('keeps the credential out of the success DTOs', async () => {
		// A successful connect returns the public DTO only; the hint is the last four characters.
		const connect = ConnectIntervals({
			gateway: intervalsGateway(
				scripted(() => jsonResponse(200, { id: 'i77', name: 'Test Rider' })).deps
			),
			store: memoryConnectionStore(),
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => false
		});
		const connected = await connect(API_KEY);
		if (!connected.ok) throw new Error('connect should succeed');
		expect(JSON.stringify(connected.value)).not.toContain(API_KEY);
		expect(JSON.stringify(connected.value)).toContain(API_KEY.slice(-4));

		const complete = CompleteOAuthConnect({
			config: memoryOAuthConfigSource(),
			pending: memoryPendingOAuthStore(pending),
			exchange: oauthRouteGateway(
				dispatch({ exchange: () => jsonResponse(200, { access_token: TOKEN }) }).deps
			),
			gateway: intervalsGateway(
				scripted(() => jsonResponse(200, { id: 'i77', name: 'Test Rider' })).deps
			),
			store: memoryConnectionStore(),
			state: memoryImportState(),
			bus: new EventBus(),
			clock: fixedClock(1),
			riding: () => false
		});
		const finished = await complete({ code: 'fake-code', state: 'state-1' });
		if (!finished.ok) throw new Error('complete should succeed');
		expect(JSON.stringify(finished.value)).not.toContain(TOKEN);
		expect(JSON.stringify(finished.value)).toContain(TOKEN.slice(-4));
	});
});

describe('the sweep', () => {
	it('finds no sentinel in any error, URL, body or header but Authorization', () => {
		expect(failures.length).toBeGreaterThanOrEqual(20);
		for (const { mode, error } of failures)
			for (const secret of SECRETS)
				expect(error, `${mode} leaked a credential`).not.toContain(secret);
		for (const call of calls) {
			for (const secret of SECRETS) {
				expect(call.url, 'credential in a URL').not.toContain(secret);
				if (typeof call.init.body === 'string')
					expect(call.init.body, 'credential in a body').not.toContain(secret);
			}
			const headers = JSON.stringify(call.init.headers ?? {});
			if (SECRETS.some((secret) => headers.includes(secret)))
				expect(headers, 'credential outside the Authorization header').toContain('Authorization');
		}
		// Sanity: the credentials really did travel, in the Authorization header only.
		expect(
			calls.some((call) => JSON.stringify(call.init.headers).includes(`Bearer ${TOKEN}`))
		).toBe(true);
		expect(calls.some((call) => JSON.stringify(call.init.headers).includes('Basic '))).toBe(true);
	});
});
