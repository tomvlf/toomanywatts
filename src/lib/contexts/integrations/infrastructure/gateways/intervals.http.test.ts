// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { failure, intervalsGateway, json, request } from './intervals.http';

const connection = {
	athleteId: 'i9',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'abcd',
	key: 'k'
};
const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });

function setup(response: Response | Error, online = true) {
	const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
		if (response instanceof Error) throw response;
		return response;
	});
	return { gateway: intervalsGateway({ fetch, online: () => online }), fetch };
}

describe('intervalsGateway', () => {
	it('asks for the key owner with Basic auth, no cookies and no redirects', async () => {
		const { gateway, fetch } = setup(reply(200, { id: 'i9', name: 'Ann' }));
		expect(await gateway.athlete('secret')).toEqual({ ok: true, value: { id: 'i9', name: 'Ann' } });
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
		expect((await setup(reply(200, 'x')).gateway.athlete('k')).ok).toBe(false);
		expect((await setup(reply(401, {})).gateway.athlete('k')).ok).toBe(false);
	});
});

const fileOf = () => ({ filename: 'f', bytes: new Uint8Array(), name: 'n', externalId: 'e' });

describe('request', () => {
	const deps = (fetch: () => Promise<Response>, online = true) => ({ fetch, online: () => online });

	it('sends nothing offline', async () => {
		const fetch = vi.fn();
		expect(await request(deps(fetch, false), 'k', '/athlete/0')).toEqual({
			ok: false,
			error: 'Intervals.icu is unavailable offline.'
		});
		expect(fetch).not.toHaveBeenCalled();
	});

	it('never leaves the Intervals.icu origin, whatever the path', async () => {
		const fetch = vi.fn(async (_url: string) => reply(200, {}));
		await request({ fetch, online: () => true }, 'k', '@evil.example/');
		expect(new URL(fetch.mock.calls[0][0]).origin).toBe('https://intervals.icu');
	});

	it('names network failures and timeouts', async () => {
		const down = await request(
			deps(() => Promise.reject(new TypeError('fetch'))),
			'k',
			'/x'
		);
		expect(down).toEqual({
			ok: false,
			error: 'Cannot reach Intervals.icu. Check the connection and try again.'
		});
		const slow = await request(
			deps(() => Promise.reject(new DOMException('slow', 'TimeoutError'))),
			'k',
			'/x'
		);
		expect(!slow.ok && slow.error).toMatch(/did not answer in time/);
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
		expect((await intervalsGateway().athlete('k')).ok).toBe(true);
		expect(fetch).toHaveBeenCalledOnce();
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
			fields: 'id,start_date_local,type,name,external_id,source,file_type'
		});
		expect((await setup(reply(500, [])).gateway.activities(connection, 'a', 'b')).ok).toBe(false);
		expect((await setup(reply(200, 'x')).gateway.activities(connection, 'a', 'b')).ok).toBe(false);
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
