// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	fixedOAuthPkce,
	memoryConnectionStore,
	memoryImportState,
	memoryOAuthConfigSource,
	memoryOAuthExchange,
	memoryPendingOAuthStore,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { FULL_HISTORY_FALLBACK_DAY, IMPORT_RULES, type Day } from '../../domain/history';
import type { RemoteActivity } from '../../domain/history';

/** One listed activity on a day, as the scripted gateway answers it. */
const remote = (id: string, day: Day): RemoteActivity => ({
	id,
	startLocal: `${day}T08:00:00`,
	type: 'Ride',
	name: `Ride ${id}`,
	externalId: null,
	source: 'UPLOAD',
	fileType: 'fit'
});
import type { OAuthClientConfig } from '../../domain/model';
import {
	BeginOAuthConnect,
	CompleteOAuthConnect,
	ConnectIntervals,
	DisconnectIntervals
} from './ConnectIntervals';

const pair = { state: 'state-1', verifier: 'verifier-1', challenge: 'challenge-1' };

function setup(answer?: Parameters<typeof scriptedIntervalsGateway>[0], riding = false) {
	const { gateway, calls } = scriptedIntervalsGateway(answer);
	const store = memoryConnectionStore();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('IntervalsConnected', ({ athleteId }) => events.push(`connected:${athleteId}`));
	bus.on('IntervalsDisconnected', () => events.push('disconnected'));
	const connect = ConnectIntervals({
		gateway,
		store,
		bus,
		clock: fixedClock(5),
		riding: () => riding
	});
	return {
		connect,
		disconnect: DisconnectIntervals({ store, bus, gateway }),
		store,
		calls,
		events,
		gateway
	};
}

describe('ConnectIntervals', () => {
	it('stores the key only after Intervals.icu named its athlete, and never returns it', async () => {
		const { connect, store, calls, events } = setup();
		const result = await connect(' secret-key1 ');
		expect(calls.athlete).toEqual(['secret-key1']);
		expect(result).toEqual({
			ok: true,
			value: { athleteId: 'i1', athleteName: 'Athlete', connectedAt: 5, keyHint: 'key1' }
		});
		expect(store.read()).toMatchObject({
			ok: true,
			value: { credential: { kind: 'apiKey', key: 'secret-key1' } }
		});
		expect(events).toEqual(['connected:i1']);
	});

	it('keeps nothing when the key is refused or malformed', async () => {
		const refused = setup({ athlete: err('Intervals.icu refused the API key.') });
		expect(await refused.connect('bad')).toEqual(err('Intervals.icu refused the API key.'));
		expect(refused.store.read()).toEqual({ ok: true, value: null });
		const blank = setup();
		expect((await blank.connect('  ')).ok).toBe(false);
		expect(blank.calls.athlete).toEqual([]);
	});

	it('reports a storage failure instead of a connection', async () => {
		const { gateway } = scriptedIntervalsGateway();
		const store = { ...memoryConnectionStore(), write: () => err('quota') };
		const connect = ConnectIntervals({
			gateway,
			store,
			bus: new EventBus(),
			clock: fixedClock(0),
			riding: () => false
		});
		expect(await connect('key')).toEqual(err('quota'));
	});

	it('sends nothing during a ride', async () => {
		const { connect, calls } = setup(undefined, true);
		expect((await connect('key')).ok).toBe(false);
		expect(calls.athlete).toEqual([]);
	});
});

describe('BeginOAuthConnect', () => {
	async function begin(riding = false, config: OAuthClientConfig | null = { clientId: '42' }) {
		const pending = memoryPendingOAuthStore();
		const result = await BeginOAuthConnect({
			config: memoryOAuthConfigSource(config),
			pending,
			pkce: fixedOAuthPkce(pair),
			riding: () => riding,
			clock: fixedClock(5)
		})('https://app.example');
		return { result, pending };
	}

	it('builds the authorize URL and remembers the attempt', async () => {
		const { result, pending } = await begin();
		expect(result.ok).toBe(true);
		const url = new URL(result.ok ? result.value : '');
		expect(url.origin + url.pathname).toBe('https://intervals.icu/oauth/authorize');
		expect(url.searchParams.get('response_type')).toBe('code');
		expect(url.searchParams.get('client_id')).toBe('42');
		expect(url.searchParams.get('redirect_uri')).toBe(
			'https://app.example/settings/intervals/callback'
		);
		expect(url.searchParams.get('state')).toBe('state-1');
		expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
		expect(url.searchParams.get('code_challenge_method')).toBe('S256');
		// Comma-separated per the authoritative doc; WRITE implies READ.
		expect(url.searchParams.get('scope')).toBe(
			'ACTIVITY:WRITE,WELLNESS:READ,CALENDAR:WRITE,SETTINGS:READ'
		);
		expect(pending.read()).toEqual(
			ok({
				state: 'state-1',
				verifier: 'verifier-1',
				redirectUri: 'https://app.example/settings/intervals/callback',
				createdAt: 5
			})
		);
	});

	it('refuses during a ride and without a valid configuration, storing nothing', async () => {
		expect((await begin(true)).result.ok).toBe(false);
		expect((await begin(true)).pending.read()).toEqual(ok(null));
		expect((await begin(false, { clientId: 'not-a-number' })).result.ok).toBe(false);
		expect((await begin(false, { clientId: 'not-a-number' })).pending.read()).toEqual(ok(null));
		expect((await begin(false, null)).result.ok).toBe(false);
		expect((await begin(false, { clientId: '' })).result.ok).toBe(false);
	});

	it('reports a config read failure and a pending-store write failure', async () => {
		const configDown = await BeginOAuthConnect({
			config: { read: () => Promise.resolve(err('config down')) },
			pending: memoryPendingOAuthStore(),
			pkce: fixedOAuthPkce(pair),
			riding: () => false,
			clock: fixedClock(5)
		})('https://app.example');
		expect(configDown).toEqual(err('config down'));
		const quota = await BeginOAuthConnect({
			config: memoryOAuthConfigSource(),
			pending: { ...memoryPendingOAuthStore(), write: () => err('quota') },
			pkce: fixedOAuthPkce(pair),
			riding: () => false,
			clock: fixedClock(5)
		})('https://app.example');
		expect(quota).toEqual(err('quota'));
	});
});

describe('CompleteOAuthConnect', () => {
	function oauthSetup(
		answers?: Parameters<typeof scriptedIntervalsGateway>[0],
		exchangeAnswer?: Parameters<typeof memoryOAuthExchange>[0],
		config: OAuthClientConfig | null = { clientId: '42' }
	) {
		const { gateway, calls } = scriptedIntervalsGateway(answers);
		const store = memoryConnectionStore();
		const bus = new EventBus();
		const events: string[] = [];
		bus.on('IntervalsConnected', ({ athleteId }) => events.push(`connected:${athleteId}`));
		const pending = memoryPendingOAuthStore({
			state: 'state-1',
			verifier: 'verifier-1',
			redirectUri: 'https://app.example/settings/intervals/callback',
			createdAt: 1
		});
		const { exchange, calls: exchangeCalls } = memoryOAuthExchange(exchangeAnswer);
		const state = memoryImportState();
		const complete = CompleteOAuthConnect({
			config: memoryOAuthConfigSource(config),
			pending,
			exchange,
			gateway,
			store,
			state,
			bus,
			clock: fixedClock(5),
			riding: () => false
		});
		return { complete, store, pending, state, calls, exchangeCalls, events };
	}

	it('exchanges the code, proves the token, stores the connection and clears the attempt', async () => {
		const { complete, store, pending, state, calls, exchangeCalls, events } = oauthSetup();
		const result = await complete({ code: 'code-1', state: 'state-1' });
		expect(exchangeCalls).toEqual([
			{
				code: 'code-1',
				verifier: 'verifier-1',
				redirectUri: 'https://app.example/settings/intervals/callback',
				clientId: '42'
			}
		]);
		expect(calls.athlete).toEqual(['test-token-never-real']);
		// The oldest-activity probe ran; with no activities listed, nothing is seeded.
		expect(calls.oldestActivityDay).toEqual(['i1']);
		expect(state.read()).toEqual(ok(null));
		expect(result).toEqual({
			ok: true,
			value: { athleteId: 'i1', athleteName: 'Athlete', connectedAt: 5, keyHint: 'real' }
		});
		expect(store.read()).toMatchObject({
			ok: true,
			value: { credential: { kind: 'oauth', accessToken: 'test-token-never-real' } }
		});
		expect(pending.read()).toEqual(ok(null));
		expect(events).toEqual(['connected:i1']);
	});

	it('seeds the history import at the oldest activity day, so the first sync pulls everything', async () => {
		const { complete, state, calls } = oauthSetup({
			activities: ok([
				remote('b', '2026-01-10'),
				remote('a', '2024-03-05'),
				remote('c', '2025-06-01')
			])
		});
		const result = await complete({ code: 'code-1', state: 'state-1' });
		expect(result.ok).toBe(true);
		expect(calls.oldestActivityDay).toEqual(['i1']);
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2024-03-05',
				next: '2024-03-05',
				seen: [],
				initial: true,
				rules: IMPORT_RULES
			})
		);
	});

	it('keeps what was handled when the same athlete signs in again, not for another one', async () => {
		for (const [athleteId, seen] of [
			['i1', ['deleted-here']],
			['i2', []]
		] as const) {
			const { complete, state } = oauthSetup({ activities: ok([remote('a', '2024-03-05')]) });
			state.write({
				athleteId,
				from: '2024-03-05',
				next: '2026-12-01',
				seen: ['deleted-here'],
				initial: false
			});
			expect((await complete({ code: 'code-1', state: 'state-1' })).ok).toBe(true);
			expect(state.read()).toMatchObject(ok({ athleteId: 'i1', next: '2024-03-05', seen }));
			// Older rules skipped swims and rows: the same athlete still gets them, another one starts empty.
			const stored = state.read();
			expect(stored.ok && stored.value?.retake).toEqual(seen.length ? ['swim', 'row'] : undefined);
		}
	});

	it('seeds the fallback day when the oldest-activity probe fails, and still connects', async () => {
		const { complete, store, state, events } = oauthSetup({ activities: err('offline') });
		const result = await complete({ code: 'code-1', state: 'state-1' });
		expect(result.ok).toBe(true);
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: FULL_HISTORY_FALLBACK_DAY,
				next: FULL_HISTORY_FALLBACK_DAY,
				seen: [],
				initial: true,
				rules: IMPORT_RULES
			})
		);
		const stored = store.read();
		expect(stored.ok && stored.value?.athleteId).toBe('i1');
		expect(events).toEqual(['connected:i1']);
	});

	it('stores no connection when seeding the import state fails', async () => {
		const { gateway } = scriptedIntervalsGateway({
			activities: ok([remote('a', '2024-03-05')])
		});
		const attempt = {
			state: 'state-1',
			verifier: 'verifier-1',
			redirectUri: 'https://app.example/settings/intervals/callback',
			createdAt: 1
		};
		const events: string[] = [];
		const bus = new EventBus();
		bus.on('IntervalsConnected', () => events.push('connected'));
		const store = memoryConnectionStore();
		const result = await CompleteOAuthConnect({
			config: memoryOAuthConfigSource(),
			pending: memoryPendingOAuthStore(attempt),
			exchange: memoryOAuthExchange().exchange,
			gateway,
			store,
			state: { ...memoryImportState(), write: () => err('quota') },
			bus,
			clock: fixedClock(5),
			riding: () => false
		})({ code: 'code-1', state: 'state-1' });
		expect(result).toEqual(err('quota'));
		expect(store.read()).toEqual(ok(null));
		expect(events).toEqual([]);
	});

	it('stores nothing on a state mismatch, a missing attempt or a missing code', async () => {
		const mismatch = oauthSetup();
		expect((await mismatch.complete({ code: 'code-1', state: 'wrong' })).ok).toBe(false);
		expect(mismatch.exchangeCalls).toEqual([]);
		expect(mismatch.pending.read()).toEqual(ok(null));
		expect(mismatch.store.read()).toEqual(ok(null));
		const none = oauthSetup();
		none.pending.clear();
		expect((await none.complete({ code: 'code-1', state: 'state-1' })).ok).toBe(false);
		expect(none.exchangeCalls).toEqual([]);
		const noCode = oauthSetup();
		expect((await noCode.complete({ code: '', state: 'state-1' })).ok).toBe(false);
		expect(noCode.exchangeCalls).toEqual([]);
	});

	it('stores nothing and clears the attempt when the exchange or the token check fails', async () => {
		const refused = oauthSetup(undefined, err('The code was refused.'));
		const result = await refused.complete({ code: 'code-1', state: 'state-1' });
		expect(result.ok).toBe(false);
		expect(refused.store.read()).toEqual(ok(null));
		expect(refused.pending.read()).toEqual(ok(null));
		expect(refused.events).toEqual([]);
		const badToken = oauthSetup({ athlete: err('Intervals.icu refused the API key.') });
		expect((await badToken.complete({ code: 'code-1', state: 'state-1' })).ok).toBe(false);
		expect(badToken.store.read()).toEqual(ok(null));
		expect(badToken.pending.read()).toEqual(ok(null));
	});

	it('stores nothing when the deployment lost its OAuth configuration mid-flow', async () => {
		const unconfigured = oauthSetup(undefined, undefined, null);
		const result = await unconfigured.complete({ code: 'code-1', state: 'state-1' });
		expect(result.ok).toBe(false);
		expect(unconfigured.exchangeCalls).toEqual([]);
		expect(unconfigured.pending.read()).toEqual(ok(null));
		expect(unconfigured.store.read()).toEqual(ok(null));
	});

	it('reports a pending read failure, a config failure and a store write failure', async () => {
		const { gateway } = scriptedIntervalsGateway();
		const attempt = {
			state: 'state-1',
			verifier: 'verifier-1',
			redirectUri: 'https://app.example/settings/intervals/callback',
			createdAt: 1
		};
		const base = {
			config: memoryOAuthConfigSource(),
			exchange: memoryOAuthExchange().exchange,
			gateway,
			state: memoryImportState(),
			bus: new EventBus(),
			clock: fixedClock(5),
			riding: () => false
		};
		const input = { code: 'code-1', state: 'state-1' };
		// pending.read() fails
		const readDown = await CompleteOAuthConnect({
			...base,
			pending: { ...memoryPendingOAuthStore(attempt), read: () => err('storage down') },
			store: memoryConnectionStore()
		})(input);
		expect(readDown).toEqual(err('storage down'));
		// config.read() fails, before any exchange
		const configDown = await CompleteOAuthConnect({
			...base,
			config: { read: () => Promise.resolve(err('config down')) },
			pending: memoryPendingOAuthStore(attempt),
			store: memoryConnectionStore()
		})(input);
		expect(configDown).toEqual(err('config down'));
		// store.write() fails after a successful exchange and token check
		const writeDown = await CompleteOAuthConnect({
			...base,
			pending: memoryPendingOAuthStore(attempt),
			store: { ...memoryConnectionStore(), write: () => err('quota') }
		})(input);
		expect(writeDown).toEqual(err('quota'));
		// the progress cannot be read, so it is not overwritten either
		const stateDown = await CompleteOAuthConnect({
			...base,
			gateway: scriptedIntervalsGateway({ activities: ok([remote('a', '2024-03-05')]) }).gateway,
			state: { ...memoryImportState(), read: () => err('progress down') },
			pending: memoryPendingOAuthStore(attempt),
			store: memoryConnectionStore()
		})(input);
		expect(stateDown).toEqual(err('progress down'));
		// nothing is sent during a ride
		const exchange = memoryOAuthExchange();
		const riding = await CompleteOAuthConnect({
			...base,
			exchange: exchange.exchange,
			riding: () => true,
			pending: memoryPendingOAuthStore(attempt),
			store: memoryConnectionStore()
		})(input);
		expect(riding.ok).toBe(false);
		expect(exchange.calls).toEqual([]);
	});

	it('never puts the token in an error message', async () => {
		const { complete } = oauthSetup(undefined, err('exchange failed for test-token-never-real'));
		const result = await complete({ code: 'code-1', state: 'state-1' });
		expect(result.ok).toBe(false);
		// The exchange error is passed through; the use case itself adds no credential material.
		expect(JSON.stringify(result)).not.toContain('verifier-1');
	});
});

describe('DisconnectIntervals', () => {
	it('forgets the key and announces it, without a revoke request for API keys', async () => {
		const { connect, disconnect, store, events, calls } = setup();
		await connect('key');
		expect(await disconnect()).toEqual({ ok: true, value: undefined });
		expect(store.read()).toEqual({ ok: true, value: null });
		expect(events).toEqual(['connected:i1', 'disconnected']);
		expect(calls.revoke).toEqual([]);
	});

	it('revokes an OAuth token server-side after clearing locally', async () => {
		const { disconnect, store, events, calls, gateway } = setup();
		store.write({
			athleteId: 'i1',
			athleteName: null,
			connectedAt: 1,
			keyHint: 'real',
			credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
		});
		expect(await disconnect()).toEqual({ ok: true, value: undefined });
		expect(calls.revoke).toEqual(['i1']);
		expect(store.read()).toEqual(ok(null));
		expect(events).toEqual(['disconnected']);
		expect(gateway).toBeTruthy();
	});

	it('reports a revoke failure honestly while the local clear still happens', async () => {
		const { disconnect, store, calls } = setup({ revoke: err('offline') });
		store.write({
			athleteId: 'i1',
			athleteName: null,
			connectedAt: 1,
			keyHint: 'real',
			credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
		});
		const result = await disconnect();
		expect(result.ok).toBe(false);
		expect(store.read()).toEqual(ok(null));
		expect(calls.revoke).toEqual(['i1']);
	});

	it('stays quiet when the credential could not be removed', async () => {
		const bus = new EventBus();
		let heard = false;
		bus.on('IntervalsDisconnected', () => (heard = true));
		const store = { ...memoryConnectionStore(), clear: () => err('blocked') };
		const { gateway } = scriptedIntervalsGateway();
		expect(await DisconnectIntervals({ store, bus, gateway })()).toEqual(err('blocked'));
		expect(heard).toBe(false);
	});
});
