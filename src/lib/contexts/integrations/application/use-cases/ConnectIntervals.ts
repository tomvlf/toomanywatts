// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects the app to the athlete's account at Intervals.icu, and disconnects it.
 * Two ways in: a pasted personal API key, or the OAuth connect flow (authorization code
 * with PKCE, exchanged through the optional same-origin route).
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { FULL_HISTORY_FALLBACK_DAY, IMPORT_RULES, retakeOf } from '../../domain/history';
import { RIDE_RUNNING } from '../../domain/sync';
import {
	INTERVALS_AUTHORIZE_URL,
	OAUTH_CALLBACK_PATH,
	OAUTH_SCOPES,
	credentialHint,
	keyHint,
	parseApiKey,
	type IntervalsConnection,
	type StoredConnection
} from '../../domain/model';
import type {
	Clock,
	ConnectionStore,
	ImportStateStore,
	IntervalsGateway,
	OAuthConfigSource,
	OAuthExchange,
	OAuthPkce,
	PendingOAuthStore,
	RideInProgress
} from '../../domain/ports';
import '../../domain/events';

/** Strip the credential: pages only ever see who is connected. */
export const withoutKey = ({
	athleteId,
	athleteName,
	connectedAt,
	keyHint
}: StoredConnection): IntervalsConnection => ({ athleteId, athleteName, connectedAt, keyHint });

/**
 * Check a key with Intervals.icu, then keep it in this browser. Nothing is stored unless
 * Intervals.icu accepted the key and named its athlete, so a typo never looks connected.
 */
export const ConnectIntervals =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the credential on this device. */
		store: ConnectionStore;
		/** Announces that an account was connected. */
		bus: EventBus;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (raw: string): Promise<Result<IntervalsConnection>> => {
		if (deps.riding()) return err(RIDE_RUNNING);
		const key = parseApiKey(raw);
		if (!key.ok) return key;
		const credential = { kind: 'apiKey', key: key.value } as const;
		const athlete = await deps.gateway.athlete(credential);
		if (!athlete.ok) return athlete;
		const connection: StoredConnection = {
			athleteId: athlete.value.id,
			athleteName: athlete.value.name,
			connectedAt: deps.clock.now(),
			keyHint: keyHint(key.value),
			credential
		};
		const saved = deps.store.write(connection);
		if (!saved.ok) return saved;
		deps.bus.emit('IntervalsConnected', { athleteId: connection.athleteId });
		return ok(withoutKey(connection));
	};

/**
 * Start the OAuth connect flow: build the Intervals.icu authorize URL and remember the
 * attempt. The UI navigates to the returned URL; the answer arrives at the callback route.
 * Refused during a ride and when the deployment has no valid OAuth client configuration.
 */
export const BeginOAuthConnect =
	(deps: {
		/** Reads the public client configuration from the optional same-origin route. */
		config: OAuthConfigSource;
		/** Remembers the attempt (sessionStorage-backed). */
		pending: PendingOAuthStore;
		/** Generates the PKCE pair and state. */
		pkce: OAuthPkce;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
		/** The current time. */
		clock: Clock;
	}) =>
	/** `origin` is the app's own origin, e.g. https://app.example. */
	async (origin: string): Promise<Result<string>> => {
		if (deps.riding()) return err(RIDE_RUNNING);
		const config = await deps.config.read();
		if (!config.ok) return config;
		if (!config.value || !/^\d+$/.test(config.value.clientId))
			return err('OAuth sign-in is not configured on this deployment.');
		const pair = await deps.pkce.generate();
		// Derived once here and reused byte-identically in the token exchange: a mismatch
		// between the two redirect_uri values is a top cause of exchange failures.
		const redirectUri = `${origin}${OAUTH_CALLBACK_PATH}`;
		const saved = deps.pending.write({
			state: pair.state,
			verifier: pair.verifier,
			redirectUri,
			createdAt: deps.clock.now()
		});
		if (!saved.ok) return saved;
		const url = new URL(INTERVALS_AUTHORIZE_URL);
		url.searchParams.set('response_type', 'code');
		url.searchParams.set('client_id', config.value.clientId);
		url.searchParams.set('redirect_uri', redirectUri);
		url.searchParams.set('scope', OAUTH_SCOPES);
		url.searchParams.set('state', pair.state);
		url.searchParams.set('code_challenge', pair.challenge);
		url.searchParams.set('code_challenge_method', 'S256');
		return ok(url.toString());
	};

/**
 * Finish the OAuth connect flow from the callback route. Verifies the state, exchanges
 * the code through the optional same-origin route, proves the token by asking Intervals.icu
 * which athlete it belongs to, and only then stores the connection. Every failure stores
 * nothing and clears the attempt: codes are single-use, so a retry starts from Settings.
 * A successful connect also seeds the history import at the athlete's first day, so the
 * sync the connect announces pulls all activities instead of only the last week. The same
 * athlete who signs in again keeps the list of handled activities, so what was deleted here
 * stays away.
 */
export const CompleteOAuthConnect = (deps: {
	/** Reads the public client configuration from the optional same-origin route. */
	config: OAuthConfigSource;
	pending: PendingOAuthStore;
	/** Exchanges the code for a token via the same-origin route. */
	exchange: OAuthExchange;
	gateway: IntervalsGateway;
	store: ConnectionStore;
	/** Remembers how far the history import got; seeded here for a full first import. */
	state: ImportStateStore;
	bus: EventBus;
	clock: Clock;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
}) => {
	/** Everything but forgetting the attempt, which happens however this ends. */
	const complete = async (input: {
		code: string;
		state: string;
	}): Promise<Result<IntervalsConnection>> => {
		if (deps.riding()) return err(`${RIDE_RUNNING} Start again from Settings.`);
		const read = deps.pending.read();
		if (!read.ok) return read;
		const pending = read.value;
		if (!pending) return err('No sign-in is in progress; start again from Settings.');
		if (input.state !== pending.state)
			return err('The sign-in answer did not match this browser; start again from Settings.');
		if (!input.code) return err('Intervals.icu sent no code; start again from Settings.');
		const config = await deps.config.read();
		if (!config.ok) return config;
		if (!config.value || !/^\d+$/.test(config.value.clientId))
			return err('OAuth sign-in is not configured on this deployment.');
		const exchanged = await deps.exchange.exchange({
			code: input.code,
			verifier: pending.verifier,
			redirectUri: pending.redirectUri,
			clientId: config.value.clientId
		});
		if (!exchanged.ok) return err(`${exchanged.error} Start again from Settings.`);
		const credential = { kind: 'oauth', accessToken: exchanged.value.accessToken } as const;
		const athlete = await deps.gateway.athlete(credential);
		if (!athlete.ok) return athlete;
		const connection: StoredConnection = {
			athleteId: athlete.value.id,
			athleteName: athlete.value.name,
			connectedAt: deps.clock.now(),
			keyHint: credentialHint(credential),
			credential
		};
		// Seed the history import at the athlete's first day, so the sync this connect
		// announces pulls all activities instead of only the last week. One wide list request
		// finds that day; when the probe fails, the fallback day still covers the whole
		// history — windows before the first activity cost one list request each, and the
		// import saves its progress and resumes within the daily request budget. An athlete
		// without activities needs no seeding. The seed marks the import as the initial
		// catch-up, whose requests may surpass the daily budget (owner decision D7) until a
		// run reaches today.
		const oldest = await deps.gateway.oldestActivityDay(connection);
		const from = oldest.ok ? oldest.value : FULL_HISTORY_FALLBACK_DAY;
		if (from) {
			const earlier = deps.state.read();
			if (!earlier.ok) return earlier;
			const same = earlier.value?.athleteId === connection.athleteId ? earlier.value : null;
			const seeded = deps.state.write({
				athleteId: connection.athleteId,
				from,
				next: from,
				seen: same?.seen ?? [],
				initial: true,
				rules: IMPORT_RULES,
				...retakeOf(same)
			});
			if (!seeded.ok) return seeded;
		}
		const saved = deps.store.write(connection);
		if (!saved.ok) return saved;
		deps.bus.emit('IntervalsConnected', { athleteId: connection.athleteId });
		return ok(withoutKey(connection));
	};
	return async (input: { code: string; state: string }): Promise<Result<IntervalsConnection>> => {
		try {
			return await complete(input);
		} finally {
			deps.pending.clear();
		}
	};
};

/**
 * Forget the credential and link in this browser; uploaded and imported activities stay.
 * OAuth tokens are also revoked server-side on a best-effort basis: the local clear always
 * happens, and a revoke failure is reported honestly instead of simulated away.
 */
export const DisconnectIntervals =
	(deps: { store: ConnectionStore; bus: EventBus; gateway: IntervalsGateway }) =>
	async (): Promise<Result<void>> => {
		const read = deps.store.read();
		const cleared = deps.store.clear();
		if (!cleared.ok) return cleared;
		deps.bus.emit('IntervalsDisconnected', {});
		if (read.ok && read.value?.credential.kind === 'oauth') {
			const revoked = await deps.gateway.revoke(read.value);
			if (!revoked.ok)
				return err(
					`Disconnected in this browser, but Intervals.icu could not revoke the token (${revoked.error}) Revoke it in your Intervals.icu settings.`
				);
		}
		return ok(undefined);
	};
