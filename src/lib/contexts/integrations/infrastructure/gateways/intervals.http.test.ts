// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { memorySyncBudget } from '../../domain/memory';
import {
	DAILY_OAUTH_REQUEST_BUDGET,
	SYNC_BUDGET_EXHAUSTED,
	type SyncBudget
} from '../../domain/sync-budget';
import {
	failure,
	intervalsGateway,
	json,
	RATE_LIMIT_MAX_WAIT_MS,
	RATE_LIMIT_RETRIES,
	request,
	RETRY_WAITS_MS
} from './intervals.http';

/** No wait between attempts; the retry tests below record their own waits. */
const noWait = () => Promise.resolve();

const connection = {
	athleteId: 'i9',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'abcd',
	credential: { kind: 'apiKey', key: 'k' } as const
};
const apiKey = (key: string) => ({ kind: 'apiKey', key }) as const;
const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });

function setup(response: Response | Error, online = true) {
	const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
		if (response instanceof Error) throw response;
		return response;
	});
	return { gateway: intervalsGateway({ fetch, online: () => online, sleep: noWait }), fetch };
}

it('sends nothing during a ride, also when the ride starts while a request waits', async () => {
	const fetch = vi.fn(async () => Promise.reject(new TypeError('fetch')));
	let riding = true;
	const deps = {
		fetch,
		online: () => true,
		sleep: async () => void (riding = true),
		riding: () => riding
	};
	const refused = { ok: false, error: 'Intervals.icu waits until the ride ends.' };
	expect(await request(deps, apiKey('k'), '/athlete/0')).toEqual(refused);
	expect(fetch).not.toHaveBeenCalled();
	riding = false;
	expect(await request(deps, apiKey('k'), '/athlete/0')).toEqual(refused);
	expect(fetch).toHaveBeenCalledTimes(1);
	expect(await intervalsGateway(deps, undefined, () => true).athlete(apiKey('k'))).toEqual(refused);
});

describe('request header handling', () => {
	it('accepts Headers instances and header arrays, keeping the credential authoritative', async () => {
		const { fetch } = setup(reply(200, {}));
		const deps = { fetch, online: () => true, sleep: noWait };
		await request(deps, apiKey('k'), '/athlete/i9/events', {
			headers: new Headers({ 'X-Custom': 'one', Authorization: 'Bearer forged' })
		});
		await request(deps, apiKey('k'), '/athlete/i9/events', { headers: [['X-Custom', 'two']] });
		const first = fetch.mock.calls[0][1].headers as Record<string, string>;
		const second = fetch.mock.calls[1][1].headers as Record<string, string>;
		expect(first['x-custom']).toBe('one'); // Headers instances normalize names to lowercase
		expect(second['X-Custom']).toBe('two');
		// A caller-supplied Authorization header never replaces the credential.
		expect(first.Authorization).toBe(`Basic ${btoa('API_KEY:k')}`);
		expect(second.Authorization).toBe(`Basic ${btoa('API_KEY:k')}`);
	});
});

describe('intervalsGateway', () => {
	it('asks for the key owner with Basic auth, no cookies and no redirects', async () => {
		const { gateway, fetch } = setup(reply(200, { id: 'i9', name: 'Ann' }));
		expect(await gateway.athlete(apiKey('secret'))).toEqual({
			ok: true,
			value: { id: 'i9', name: 'Ann' }
		});
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe('https://intervals.icu/api/v1/athlete/0');
		expect(url).not.toContain('secret');
		expect(init).toMatchObject({
			headers: { Authorization: `Basic ${btoa('API_KEY:secret')}` },
			credentials: 'omit',
			redirect: 'error',
			cache: 'no-store'
		});
	});

	it('uses Bearer auth for an OAuth access token', async () => {
		const { gateway, fetch } = setup(reply(200, { id: 'i9', name: 'Ann' }));
		const credential = { kind: 'oauth', accessToken: 'test-token-never-real' } as const;
		expect(await gateway.athlete(credential)).toEqual({
			ok: true,
			value: { id: 'i9', name: 'Ann' }
		});
		const [url, init] = fetch.mock.calls[0];
		expect(url).not.toContain('test-token-never-real');
		expect(init).toMatchObject({
			headers: { Authorization: 'Bearer test-token-never-real' }
		});
	});

	it('revokes an OAuth token with DELETE and never for an API key', async () => {
		const oauth = {
			...connection,
			credential: { kind: 'oauth', accessToken: 'test-token-never-real' } as const
		};
		const { gateway, fetch } = setup(reply(200, {}));
		expect(await gateway.revoke(oauth)).toEqual({ ok: true, value: undefined });
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe('https://intervals.icu/api/v1/disconnect-app');
		expect(init.method).toBe('DELETE');
		expect(init).toMatchObject({ headers: { Authorization: 'Bearer test-token-never-real' } });
		const keyOnly = setup(reply(200, {}));
		expect(await keyOnly.gateway.revoke(connection)).toEqual({ ok: true, value: undefined });
		expect(keyOnly.fetch).not.toHaveBeenCalled();
		expect((await setup(reply(401, {})).gateway.revoke(oauth)).ok).toBe(false);
	});

	it('uploads one file with its name and external ID', async () => {
		const { gateway, fetch } = setup(reply(201, { activities: [{ id: 'a1' }] }));
		const file = {
			filename: 'r.fit',
			bytes: new Uint8Array([1, 2]),
			name: 'Too Many Watts ride',
			externalId: 'toomanywatts:r'
		};
		expect(await gateway.upload(connection, file)).toEqual({
			ok: true,
			value: { remoteId: 'a1', created: true }
		});
		const [url, init] = fetch.mock.calls[0];
		const sent = new URL(url);
		expect(sent.pathname).toBe('/api/v1/athlete/i9/activities');
		expect(sent.searchParams.get('external_id')).toBe('toomanywatts:r');
		expect(sent.searchParams.get('name')).toBe('Too Many Watts ride');
		expect(init.method).toBe('POST');
		const body = init.body as FormData;
		expect((body.get('file') as File).name).toBe('r.fit');
	});

	it('reports a failed or unreadable upload', async () => {
		expect((await setup(reply(500, {})).gateway.upload(connection, fileOf())).ok).toBe(false);
		expect((await setup(reply(200, 'x')).gateway.upload(connection, fileOf())).ok).toBe(false);
		expect((await setup(reply(200, 'x')).gateway.athlete(apiKey('k'))).ok).toBe(false);
		expect((await setup(reply(401, {})).gateway.athlete(apiKey('k'))).ok).toBe(false);
	});
});

const fileOf = () => ({ filename: 'f', bytes: new Uint8Array(), name: 'n', externalId: 'e' });

describe('request', () => {
	const deps = (fetch: () => Promise<Response>, online = true) => ({
		fetch,
		online: () => online,
		sleep: noWait
	});

	it('sends nothing offline', async () => {
		const fetch = vi.fn();
		expect(await request(deps(fetch, false), apiKey('k'), '/athlete/0')).toEqual({
			ok: false,
			error: 'Intervals.icu is unavailable offline.'
		});
		expect(fetch).not.toHaveBeenCalled();
	});

	it('never leaves the Intervals.icu origin, whatever the path', async () => {
		const fetch = vi.fn(async (_url: string) => reply(200, {}));
		await request({ fetch, online: () => true, sleep: noWait }, apiKey('k'), '@evil.example/');
		expect(new URL(fetch.mock.calls[0][0]).origin).toBe('https://intervals.icu');
	});

	it('names network failures and timeouts', async () => {
		const down = await request(
			deps(() => Promise.reject(new TypeError('fetch'))),
			apiKey('k'),
			'/x'
		);
		expect(down).toEqual({
			ok: false,
			error: 'Cannot reach Intervals.icu. Check the connection and try again.'
		});
		const slow = await request(
			deps(() => Promise.reject(new DOMException('slow', 'TimeoutError'))),
			apiKey('k'),
			'/x'
		);
		expect(!slow.ok && slow.error).toMatch(/did not answer in time/);
	});
});

describe('transient failure retries (D8)', () => {
	it('waits through a brief offline drop and then sends the request', async () => {
		let online = false;
		const waits: number[] = [];
		const fetch = vi.fn(async () => reply(200, { id: 'i9' }));
		const result = await request(
			{
				fetch,
				online: () => online,
				sleep: async (ms: number) => {
					waits.push(ms);
					// The connection comes back during the second wait.
					if (waits.length === 2) online = true;
				}
			},
			apiKey('k'),
			'/athlete/0'
		);
		expect(result.ok).toBe(true);
		expect(waits).toEqual(RETRY_WAITS_MS.slice(0, 2));
		expect(fetch).toHaveBeenCalledOnce();
	});

	it('reports the same offline error once the waits are spent, without sending', async () => {
		const waits: number[] = [];
		const fetch = vi.fn(async () => reply(200, {}));
		const result = await request(
			{ fetch, online: () => false, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/athlete/0'
		);
		expect(result).toEqual({ ok: false, error: 'Intervals.icu is unavailable offline.' });
		expect(waits).toEqual(RETRY_WAITS_MS);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('retries a request that never reached the server, then succeeds', async () => {
		const waits: number[] = [];
		let calls = 0;
		const fetch = vi.fn(async () => {
			if (++calls === 1) throw new TypeError('fetch failed');
			return reply(200, {});
		});
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(result.ok).toBe(true);
		expect(waits).toEqual(RETRY_WAITS_MS.slice(0, 1));
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('reports an unreachable server after the waits are spent', async () => {
		const waits: number[] = [];
		const fetch = vi.fn(async () => {
			throw new TypeError('fetch failed');
		});
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(result).toEqual({
			ok: false,
			error: 'Cannot reach Intervals.icu. Check the connection and try again.'
		});
		expect(waits).toEqual(RETRY_WAITS_MS);
		expect(fetch).toHaveBeenCalledTimes(RETRY_WAITS_MS.length + 1);
	});

	it('does not retry a timeout or a server answer', async () => {
		const waits: number[] = [];
		const sleep = async (ms: number) => void waits.push(ms);
		const slow = await request(
			{
				fetch: () => Promise.reject(new DOMException('slow', 'TimeoutError')),
				online: () => true,
				sleep
			},
			apiKey('k'),
			'/x'
		);
		expect(!slow.ok && slow.error).toMatch(/did not answer in time/);
		const answered = await request(
			{ fetch: async () => reply(500, {}), online: () => true, sleep },
			apiKey('k'),
			'/x'
		);
		expect(answered).toEqual({
			ok: false,
			error: 'Intervals.icu answered with an error (HTTP 500).',
			scope: 'server'
		});
		expect(waits).toEqual([]);
	});

	it('stops retrying when the daily budget runs out mid-retry', async () => {
		const oauth = { kind: 'oauth', accessToken: 'test-token-never-real' } as const;
		const now = Date.parse('2026-12-29T10:00:00Z');
		const store = memorySyncBudget({ day: '2026-12-29', remaining: 2 });
		const waits: number[] = [];
		const fetch = vi.fn(async () => {
			throw new TypeError('fetch failed');
		});
		const result = await request(
			{
				fetch,
				online: () => true,
				sleep: async (ms: number) => void waits.push(ms),
				budget: { store, now: () => now }
			},
			oauth,
			'/x'
		);
		// Two attempts spent the budget; the third is refused without network I/O.
		expect(result).toEqual({ ok: false, error: SYNC_BUDGET_EXHAUSTED });
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(waits).toEqual(RETRY_WAITS_MS.slice(0, 2));
	});
});

describe('rate-limit retries (sync efficiency)', () => {
	it('waits out a 429 as the Retry-After header asks, then succeeds', async () => {
		const waits: number[] = [];
		let calls = 0;
		const fetch = vi.fn(async () => {
			if (++calls === 1) return reply(429, {}, { 'Retry-After': '30' });
			return reply(200, { id: 'i9' });
		});
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(result.ok).toBe(true);
		expect(waits).toEqual([30_000]);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('caps a long Retry-After wait at one minute', async () => {
		const waits: number[] = [];
		let calls = 0;
		const fetch = vi.fn(async () => {
			if (++calls === 1) return reply(429, {}, { 'Retry-After': '3600' });
			return reply(200, {});
		});
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(result.ok).toBe(true);
		expect(waits).toEqual([RATE_LIMIT_MAX_WAIT_MS]);
	});

	it('reports the honest error once the rate-limit waits are spent', async () => {
		const waits: number[] = [];
		const fetch = vi.fn(async () => reply(429, {}, { 'Retry-After': '5' }));
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(result).toEqual({
			ok: false,
			error: 'Intervals.icu asks to wait 5 s before the next request.'
		});
		expect(waits).toEqual([5_000, 5_000]);
		expect(fetch).toHaveBeenCalledTimes(RATE_LIMIT_RETRIES + 1);
	});

	it('does not retry a 429 without a Retry-After header', async () => {
		const waits: number[] = [];
		const fetch = vi.fn(async () => reply(429, {}));
		const result = await request(
			{ fetch, online: () => true, sleep: async (ms: number) => void waits.push(ms) },
			apiKey('k'),
			'/x'
		);
		expect(!result.ok && result.error).toMatch(/limiting requests/);
		expect(waits).toEqual([]);
		expect(fetch).toHaveBeenCalledOnce();
	});
});

describe('failure', () => {
	const of = (status: number, headers: Record<string, string> = {}) =>
		failure(new Response(null, { status, headers }));
	it('explains refused keys, rate limits and missing data', () => {
		expect(of(401)).toMatch(/refused the API key/);
		expect(of(403)).toMatch(/refused the API key/);
		expect(of(429, { 'Retry-After': '30' })).toBe(
			'Intervals.icu asks to wait 30 s before the next request.'
		);
		expect(of(429)).toMatch(/limiting requests/);
		expect(of(404)).toMatch(/does not know/);
		expect(of(502)).toBe('Intervals.icu answered with an error (HTTP 502).');
	});
	it('reads JSON or reports it unreadable', async () => {
		expect(await json(reply(200, { a: 1 }))).toEqual({ ok: true, value: { a: 1 } });
		expect((await json(reply(200, '<html>'))).ok).toBe(false);
	});
});

it('uses the browser fetch and connectivity by default', async () => {
	const fetch = vi.fn(async () => reply(200, { id: 'i1' }));
	vi.stubGlobal('fetch', fetch);
	try {
		expect((await intervalsGateway().athlete(apiKey('k'))).ok).toBe(true);
		expect(fetch).toHaveBeenCalledOnce();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('waits with the browser timer between retries by default', async () => {
	// The default deps sleep through the real timer; stub it to run at once and let the
	// first attempt fail, so the retry through the browser sleep is exercised too.
	const fetch = vi
		.fn()
		.mockRejectedValueOnce(new TypeError('fetch failed'))
		.mockResolvedValueOnce(reply(200, { id: 'i1' }));
	vi.stubGlobal('fetch', fetch);
	vi.stubGlobal('setTimeout', (fn: () => void) => {
		fn();
		return 0;
	});
	try {
		expect((await intervalsGateway().athlete(apiKey('k'))).ok).toBe(true);
		expect(fetch).toHaveBeenCalledTimes(2);
	} finally {
		vi.unstubAllGlobals();
	}
});

describe('history requests', () => {
	it('lists one window with only the fields the import reads', async () => {
		const { gateway, fetch } = setup(
			reply(200, [{ id: 'a', start_date_local: '2026-12-01T08:00:00', type: 'Ride' }])
		);
		const listed = await gateway.activities(connection, '2026-12-01', '2026-12-31');
		expect(listed).toMatchObject({ ok: true, value: [{ id: 'a', type: 'Ride' }] });
		const url = new URL(fetch.mock.calls[0][0]);
		expect(url.pathname).toBe('/api/v1/athlete/i9/activities');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			oldest: '2026-12-01',
			newest: '2026-12-31T23:59:59',
			fields: 'id,start_date_local,type,name,external_id,source,file_type',
			limit: '200'
		});
		expect((await setup(reply(500, [])).gateway.activities(connection, 'a', 'b')).ok).toBe(false);
		expect((await setup(reply(200, 'x')).gateway.activities(connection, 'a', 'b')).ok).toBe(false);
	});

	it('finds the oldest activity day in one wide request with minimal fields', async () => {
		const { gateway, fetch } = setup(
			reply(200, [
				{ start_date_local: '2026-01-10T08:00:00' },
				{ start_date_local: '2024-03-05T18:30:00' },
				{ start_date_local: '2025-06-01T07:00:00' },
				{ start_date_local: 'not-a-day' }
			])
		);
		expect(await gateway.oldestActivityDay(connection)).toEqual({ ok: true, value: '2024-03-05' });
		const url = new URL(fetch.mock.calls[0][0]);
		expect(url.pathname).toBe('/api/v1/athlete/i9/activities');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			oldest: '1970-01-01',
			fields: 'start_date_local'
		});
		// No activities, an unreadable list and an HTTP error are reported honestly.
		expect(await setup(reply(200, [])).gateway.oldestActivityDay(connection)).toEqual({
			ok: true,
			value: null
		});
		expect((await setup(reply(200, {})).gateway.oldestActivityDay(connection)).ok).toBe(false);
		expect((await setup(reply(500, [])).gateway.oldestActivityDay(connection)).ok).toBe(false);
	});

	it('downloads the generated FIT file', async () => {
		const { gateway, fetch } = setup(new Response(new Uint8Array([14, 16])));
		expect(await gateway.fitFile(connection, 'a 1')).toEqual({
			ok: true,
			value: new Uint8Array([14, 16])
		});
		expect(fetch.mock.calls[0][0]).toBe('https://intervals.icu/api/v1/activity/a%201/fit-file');
		expect((await setup(reply(404, {})).gateway.fitFile(connection, 'a')).ok).toBe(false);
		const broken = {
			ok: true,
			status: 200,
			arrayBuffer: () => Promise.reject(new TypeError('network'))
		} as unknown as Response;
		expect(await setup(broken).gateway.fitFile(connection, 'a')).toEqual({
			ok: false,
			error: 'The activity file download broke off. Try again.'
		});
	});
});

describe('calendar and threshold requests', () => {
	it('asks for planned workouts only, with the fields the calendar shows', async () => {
		const { gateway, fetch } = setup(
			reply(200, [{ id: 1, start_date_local: '2026-12-18T00:00:00', name: 'Z2' }])
		);
		expect(await gateway.plannedWorkouts(connection, '2026-12-10', '2027-02-11')).toMatchObject({
			ok: true,
			value: [{ id: '1', day: '2026-12-18' }]
		});
		const url = new URL(fetch.mock.calls[0][0]);
		expect(url.pathname).toBe('/api/v1/athlete/i9/events');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			oldest: '2026-12-10',
			newest: '2027-02-11',
			category: 'WORKOUT',
			fields: 'id,start_date_local,name,type,moving_time,icu_training_load,external_id,description'
		});
	});

	it('reads the NOTE category for plan manifests', async () => {
		const { gateway, fetch } = setup(reply(200, []));
		expect(await gateway.plannedWorkouts(connection, '2026-12-10', '2027-02-11', 'NOTE')).toEqual({
			ok: true,
			value: []
		});
		const url = new URL(fetch.mock.calls[0][0]);
		expect(url.searchParams.get('category')).toBe('NOTE');
	});

	it('reads sport settings and wellness', async () => {
		const ftp = setup(reply(200, [{ types: ['Ride'], ftp: 270 }]));
		expect(await ftp.gateway.rideFtp(connection)).toEqual({ ok: true, value: 270 });
		expect(new URL(ftp.fetch.mock.calls[0][0]).pathname).toBe('/api/v1/athlete/i9/sport-settings');
		const weight = setup(reply(200, [{ id: '2026-12-16', weight: 70 }]));
		expect(await weight.gateway.latestWeight(connection, '2026-09-18', '2026-12-17')).toEqual({
			ok: true,
			value: { day: '2026-12-16', kg: 70 }
		});
		const url = new URL(weight.fetch.mock.calls[0][0]);
		expect(url.pathname).toBe('/api/v1/athlete/i9/wellness');
		expect(url.searchParams.get('fields')).toBe('id,weight');
		const past = setup(reply(200, [{ id: '2025-03-01', weight: 74 }]));
		expect(await past.gateway.weights(connection, '2024-12-18', '2025-12-17')).toEqual({
			ok: true,
			value: [{ day: '2025-03-01', kg: 74 }]
		});
		expect([...new URL(past.fetch.mock.calls[0][0]).searchParams]).toEqual([
			['oldest', '2024-12-18'],
			['newest', '2025-12-17'],
			['fields', 'id,weight']
		]);
		const night = setup(reply(200, [{ id: '2026-12-16', restingHR: 47, hrv: 64 }]));
		expect(await night.gateway.wellness(connection, '2026-10-18', '2026-12-16')).toEqual({
			ok: true,
			value: [{ day: '2026-12-16', restingHr: 47, hrv: 64, sleepSeconds: null, sleepScore: null }]
		});
		const asked = new URL(night.fetch.mock.calls[0][0]);
		expect(asked.pathname).toBe('/api/v1/athlete/i9/wellness');
		expect([...asked.searchParams]).toEqual([
			['oldest', '2026-10-18'],
			['newest', '2026-12-16'],
			['fields', 'id,restingHR,hrv,sleepSecs,sleepScore']
		]);
		expect((await setup(reply(403, {})).gateway.rideFtp(connection)).ok).toBe(false);
		expect((await setup(reply(200, 'x')).gateway.rideFtp(connection)).ok).toBe(false);
	});
});

it.each([
	[404, 'activity'],
	[422, 'activity'],
	[500, 'server'],
	[401, undefined],
	[429, undefined]
])('says whether HTTP %i concerns one activity', async (status, scope) => {
	const file = await setup(reply(status, {})).gateway.fitFile(connection, 'a');
	expect(file.ok ? null : file.scope).toBe(scope);
});

describe('calendar event writes', () => {
	const draft = {
		externalId: 'toomanywatts:plan:p1:session:s1',
		day: '2026-12-20',
		name: 'VO2 5x4',
		type: 'Ride',
		movingSeconds: 3600,
		load: 82,
		description: 'Synced from TMW; edits here are overwritten on the next sync.',
		filename: 'vo2.zwo',
		fileContents: '<workout_file/>'
	};

	it('upserts the events in one bulk request with the API field names', async () => {
		const { gateway, fetch } = setup(reply(200, []));
		expect(await gateway.upsertEvents(connection, [draft])).toEqual({ ok: true, value: undefined });
		const [url, init] = fetch.mock.calls[0];
		const sent = new URL(url);
		expect(sent.pathname).toBe('/api/v1/athlete/i9/events/bulk');
		expect(sent.searchParams.get('upsert')).toBe('true');
		expect(init.method).toBe('POST');
		expect(init.headers).toMatchObject({
			'Content-Type': 'application/json',
			Authorization: `Basic ${btoa('API_KEY:k')}`
		});
		expect(JSON.parse(init.body as string)).toEqual([
			{
				category: 'WORKOUT',
				external_id: 'toomanywatts:plan:p1:session:s1',
				start_date_local: '2026-12-20T00:00:00',
				name: 'VO2 5x4',
				type: 'Ride',
				moving_time: 3600,
				icu_training_load: 82,
				description: draft.description,
				filename: 'vo2.zwo',
				file_contents: '<workout_file/>'
			}
		]);
	});

	it('omits null fields and sends nothing for an empty list', async () => {
		const { gateway, fetch } = setup(reply(200, []));
		const bare = { ...draft, type: null, movingSeconds: null, load: null };
		expect(await gateway.upsertEvents(connection, [bare])).toEqual({ ok: true, value: undefined });
		const body = JSON.parse(fetch.mock.calls[0][1].body as string);
		expect(body[0]).not.toHaveProperty('type');
		expect(body[0]).not.toHaveProperty('moving_time');
		expect(body[0]).not.toHaveProperty('icu_training_load');
		const empty = setup(reply(200, []));
		expect(await empty.gateway.upsertEvents(connection, [])).toEqual({
			ok: true,
			value: undefined
		});
		expect(empty.fetch).not.toHaveBeenCalled();
	});

	it('maps a NOTE manifest draft with its category and without null fields', async () => {
		const { gateway, fetch } = setup(reply(200, []));
		const manifest = {
			externalId: 'toomanywatts:plan:p1:manifest',
			category: 'NOTE' as const,
			day: '2026-12-17',
			name: 'TMW plan data',
			type: null,
			movingSeconds: null,
			load: null,
			description: '{"v":1}'
		};
		expect(await gateway.upsertEvents(connection, [manifest])).toEqual({
			ok: true,
			value: undefined
		});
		expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual([
			{
				category: 'NOTE',
				external_id: 'toomanywatts:plan:p1:manifest',
				start_date_local: '2026-12-17T00:00:00',
				name: 'TMW plan data',
				description: '{"v":1}'
			}
		]);
	});

	it('reports a failed upsert and bulk-deletes events by their numeric ids', async () => {
		expect((await setup(reply(500, {})).gateway.upsertEvents(connection, [draft])).ok).toBe(false);
		const { gateway, fetch } = setup(reply(200, {}));
		expect(await gateway.deleteEvents(connection, ['123', '456'])).toEqual({
			ok: true,
			value: undefined
		});
		const [url, init] = fetch.mock.calls[0];
		expect(new URL(url).pathname).toBe('/api/v1/athlete/i9/events/bulk-delete');
		expect(init.method).toBe('PUT');
		expect(JSON.parse(init.body as string)).toEqual([{ id: 123 }, { id: 456 }]);
		expect((await setup(reply(404, {})).gateway.deleteEvents(connection, ['123'])).ok).toBe(false);
		// A non-numeric id is refused honestly instead of sending a null id.
		const refused = await setup(reply(200, {})).gateway.deleteEvents(connection, ['abc']);
		expect(refused.ok).toBe(false);
	});
});

describe('OAuth daily request budget (phase 2b)', () => {
	const oauth = { kind: 'oauth', accessToken: 'test-token-never-real' } as const;
	const now = Date.parse('2026-12-29T10:00:00Z');
	function setupBudget(initial: SyncBudget | null, response: Response) {
		const store = memorySyncBudget(initial);
		const fetch = vi.fn(async () => response);
		const gateway = intervalsGateway(
			{ fetch, online: () => true, sleep: noWait },
			{ store, now: () => now }
		);
		return { gateway, fetch, store };
	}

	it('counts each OAuth request and refuses without network I/O once the budget is spent', async () => {
		const { gateway, store } = setupBudget(null, reply(200, { id: 'i9', name: 'Ann' }));
		expect((await gateway.athlete(oauth)).ok).toBe(true);
		expect(store.read()).toEqual(
			ok({ day: '2026-12-29', remaining: DAILY_OAUTH_REQUEST_BUDGET - 1 })
		);
		const empty = setupBudget({ day: '2026-12-29', remaining: 0 }, reply(200, {}));
		const refused = await empty.gateway.athlete(oauth);
		expect(refused).toEqual({ ok: false, error: SYNC_BUDGET_EXHAUSTED });
		expect(empty.fetch).not.toHaveBeenCalled();
		// The refusal never carries the credential or an upstream reply.
		expect(JSON.stringify(refused)).not.toContain('test-token-never-real');
	});

	it('lets the server remaining header only lower the local count', async () => {
		const lower = setupBudget(
			{ day: '2026-12-29', remaining: 40 },
			reply(200, { id: 'i9', name: 'Ann' }, { 'X-RateLimit-Remaining': '12' })
		);
		expect((await lower.gateway.athlete(oauth)).ok).toBe(true);
		// One request spent, then the header lowered the count further.
		expect(lower.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 12 }));
		const higher = setupBudget(
			{ day: '2026-12-29', remaining: 40 },
			reply(200, { id: 'i9', name: 'Ann' }, { 'X-RateLimit-Remaining': '79' })
		);
		await higher.gateway.athlete(oauth);
		expect(higher.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 39 }));
	});

	it('starts a fresh budget on a new local day and never budgets API keys', async () => {
		const fresh = setupBudget({ day: '2026-12-28', remaining: 0 }, reply(200, { id: 'i9' }));
		expect((await fresh.gateway.athlete(oauth)).ok).toBe(true);
		expect(fresh.store.read()).toEqual(
			ok({ day: '2026-12-29', remaining: DAILY_OAUTH_REQUEST_BUDGET - 1 })
		);
		const keyed = setupBudget({ day: '2026-12-29', remaining: 0 }, reply(200, { id: 'i9' }));
		expect((await keyed.gateway.athlete(apiKey('k'))).ok).toBe(true);
		expect(keyed.fetch).toHaveBeenCalledOnce();
		expect(keyed.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
	});
});

describe('initial import budget exemption (D7)', () => {
	const oauth = { kind: 'oauth', accessToken: 'test-token-never-real' } as const;
	const oauthConnection = { ...connection, credential: oauth };
	const now = Date.parse('2026-12-29T10:00:00Z');
	function setupExempt(
		remaining: number,
		response: Response,
		initialImport?: (athleteId: string) => boolean
	) {
		const store = memorySyncBudget({ day: '2026-12-29', remaining });
		const fetch = vi.fn(async () => response);
		const gateway = intervalsGateway(
			{ fetch, online: () => true, sleep: noWait },
			{ store, now: () => now, ...(initialImport && { initialImport }) }
		);
		return { gateway, fetch, store };
	}

	it('lets the initial import list activities and fetch files past an exhausted budget', async () => {
		const asked: string[] = [];
		const listed = setupExempt(0, reply(200, []), (athleteId) => {
			asked.push(athleteId);
			return true;
		});
		expect((await listed.gateway.activities(oauthConnection, '2024-01-01', '2024-01-31')).ok).toBe(
			true
		);
		expect(listed.fetch).toHaveBeenCalledOnce();
		// The predicate was asked about this connection's athlete, and nothing was spent.
		expect(asked).toEqual(['i9']);
		expect(listed.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
		const file = setupExempt(0, new Response(new Uint8Array([14, 16])), () => true);
		expect((await file.gateway.fitFile(oauthConnection, 'a')).ok).toBe(true);
		expect(file.fetch).toHaveBeenCalledOnce();
		expect(file.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
	});

	it('keeps every other request budgeted while the initial import is exempt', async () => {
		const { gateway, fetch, store } = setupExempt(
			0,
			reply(200, { id: 'i9', name: 'Ann' }),
			() => true
		);
		expect(await gateway.athlete(oauth)).toEqual({ ok: false, error: SYNC_BUDGET_EXHAUSTED });
		expect(fetch).not.toHaveBeenCalled();
		expect(store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
	});

	it('budgets the import path again once the catch-up is over', async () => {
		const over = setupExempt(0, reply(200, []), () => false);
		expect(await over.gateway.activities(oauthConnection, '2024-01-01', '2024-01-31')).toEqual({
			ok: false,
			error: SYNC_BUDGET_EXHAUSTED
		});
		expect(over.fetch).not.toHaveBeenCalled();
		// No predicate at all: the list spends from the budget like any other request.
		const plain = setupExempt(5, reply(200, []));
		expect((await plain.gateway.activities(oauthConnection, '2024-01-01', '2024-01-31')).ok).toBe(
			true
		);
		expect(plain.store.read()).toEqual(ok({ day: '2026-12-29', remaining: 4 }));
	});

	it('lets the connect probe surpass the budget too', async () => {
		const { gateway, fetch, store } = setupExempt(
			0,
			reply(200, [{ start_date_local: '2024-03-05T08:00:00' }])
		);
		expect(await gateway.oldestActivityDay(oauthConnection)).toEqual(ok('2024-03-05'));
		expect(fetch).toHaveBeenCalledOnce();
		expect(store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
	});
});

describe('bulk FIT download (owner decision 2026-12-31)', () => {
	const oauth = { kind: 'oauth', accessToken: 'test-token-never-real' } as const;
	const oauthConnection = { ...connection, credential: oauth };
	const entries = (rows: [string, number[]][]) =>
		ok(rows.map(([name, bytes]) => ({ name, bytes: new Uint8Array(bytes) })));

	function setupBulk(
		response: Response,
		unzipResult: ReturnType<typeof entries> | { ok: false; error: string },
		budget?: {
			store: ReturnType<typeof memorySyncBudget>;
			initialImport?: (athleteId: string) => boolean;
		}
	) {
		const fetch = vi.fn(async (_url: string, _init: RequestInit) => response);
		const unzip = vi.fn(async () => unzipResult);
		const gateway = intervalsGateway(
			{ fetch, online: () => true, sleep: noWait, unzip },
			budget && {
				store: budget.store,
				now: () => Date.parse('2026-12-29T10:00:00Z'),
				...(budget.initialImport && { initialImport: budget.initialImport })
			}
		);
		return { gateway, fetch, unzip };
	}

	it('posts the ids comma-separated and returns only the matched files', async () => {
		const { gateway, fetch, unzip } = setupBulk(
			new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
			entries([
				['i1_Ride.fit', [1]],
				['i2_Run.fit', [2]],
				['i9_Unknown.fit', [9]]
			])
		);
		expect(await gateway.fitFiles(connection, ['i1', 'i2'])).toEqual(
			ok([
				{ id: 'i1', bytes: new Uint8Array([1]) },
				{ id: 'i2', bytes: new Uint8Array([2]) }
			])
		);
		const [url, init] = fetch.mock.calls[0];
		const sent = new URL(url);
		expect(sent.pathname).toBe('/api/v1/athlete/i9/download-fit-files');
		expect(sent.searchParams.get('ids')).toBe('i1,i2');
		expect(init.method).toBe('POST');
		expect(unzip).toHaveBeenCalledOnce();
	});

	it('answers an empty id list without any request', async () => {
		const { gateway, fetch } = setupBulk(new Response(new Uint8Array()), entries([]));
		expect(await gateway.fitFiles(connection, [])).toEqual(ok([]));
		expect(fetch).not.toHaveBeenCalled();
	});

	it('reports a failed request and a broken archive', async () => {
		const failed = await setupBulk(reply(500, {}), entries([])).gateway.fitFiles(connection, [
			'i1'
		]);
		expect(failed.ok).toBe(false);
		const broken = await setupBulk(new Response(new Uint8Array([1])), {
			ok: false,
			error: 'Invalid ZIP: end record missing'
		}).gateway.fitFiles(connection, ['i1']);
		expect(broken).toEqual({
			ok: false,
			error: 'Invalid ZIP: end record missing',
			scope: 'server'
		});
		const broke = {
			ok: true,
			status: 200,
			arrayBuffer: () => Promise.reject(new TypeError('network'))
		} as unknown as Response;
		expect(await setupBulk(broke, entries([])).gateway.fitFiles(connection, ['i1'])).toEqual({
			ok: false,
			error: 'The activity file download broke off. Try again.'
		});
	});

	it('lets the initial import surpass the budget, like the single-file download', async () => {
		const store = memorySyncBudget({ day: '2026-12-29', remaining: 0 });
		const { gateway, fetch } = setupBulk(
			new Response(new Uint8Array([1])),
			entries([['i1_Ride.fit', [1]]]),
			{ store, initialImport: () => true }
		);
		expect((await gateway.fitFiles(oauthConnection, ['i1'])).ok).toBe(true);
		expect(fetch).toHaveBeenCalledOnce();
		expect(store.read()).toEqual(ok({ day: '2026-12-29', remaining: 0 }));
		// Without the exemption the same call is refused before any network I/O.
		const budgeted = setupBulk(new Response(new Uint8Array([1])), entries([]), { store });
		expect(await budgeted.gateway.fitFiles(oauthConnection, ['i1'])).toEqual({
			ok: false,
			error: SYNC_BUDGET_EXHAUSTED
		});
		expect(budgeted.fetch).not.toHaveBeenCalled();
	});
});
