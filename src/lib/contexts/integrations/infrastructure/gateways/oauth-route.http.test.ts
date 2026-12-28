// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { OAUTH_CONFIG_PATH, OAUTH_EXCHANGE_PATH } from '../../domain/model';
import { OAUTH_NOT_CONFIGURED, oauthRouteGateway } from './oauth-route.http';

const reply = (status: number, body: unknown) =>
	new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

function setup(response: Response | Error, online = true) {
	const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
		if (response instanceof Error) throw response;
		return response;
	});
	return { gateway: oauthRouteGateway({ fetch, online: () => online }), fetch };
}

describe('oauthRouteGateway config', () => {
	it('reads the numeric client id from the same-origin route', async () => {
		const { gateway, fetch } = setup(reply(200, { clientId: '42' }));
		expect(await gateway.read()).toEqual(ok({ clientId: '42' }));
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe(OAUTH_CONFIG_PATH);
		expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store' });
	});

	it('answers null when the deployment has no route or no valid configuration', async () => {
		expect(await setup(reply(404, {})).gateway.read()).toEqual(ok(null));
		expect(await setup(reply(200, { clientId: 'not-a-number' })).gateway.read()).toEqual(ok(null));
		expect(await setup(reply(200, {})).gateway.read()).toEqual(ok(null));
		expect(await setup(reply(200, 'not json')).gateway.read()).toEqual(
			err('The OAuth route sent a reply this app cannot read.')
		);
	});

	it('reports offline and route failures honestly', async () => {
		expect((await setup(reply(200, {}), false).gateway.read()).ok).toBe(false);
		expect((await setup(reply(500, {})).gateway.read()).ok).toBe(false);
		expect((await setup(new TypeError('fetch')).gateway.read()).ok).toBe(false);
	});
});

describe('oauthRouteGateway exchange', () => {
	const input = {
		code: 'code-1',
		verifier: 'verifier-1',
		redirectUri: 'https://app.example/settings/intervals/callback',
		clientId: '42'
	};

	it('posts the code, verifier and redirect uri as JSON and reads the token', async () => {
		const { gateway, fetch } = setup(reply(200, { access_token: 'test-token-never-real' }));
		expect(await gateway.exchange(input)).toEqual(ok({ accessToken: 'test-token-never-real' }));
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe(OAUTH_EXCHANGE_PATH);
		expect(init.method).toBe('POST');
		expect(JSON.parse(String(init.body))).toEqual({
			code: 'code-1',
			code_verifier: 'verifier-1',
			redirect_uri: 'https://app.example/settings/intervals/callback',
			client_id: '42'
		});
		// The verifier travels in the body to the app's own origin only, never in a URL.
		expect(url).not.toContain('verifier-1');
	});

	it('accepts the camelCase token field too', async () => {
		const { gateway } = setup(reply(200, { accessToken: 'test-token-never-real' }));
		expect(await gateway.exchange(input)).toEqual(ok({ accessToken: 'test-token-never-real' }));
	});

	it('reports an unreadable token reply', async () => {
		expect((await setup(reply(200, 'not json')).gateway.exchange(input)).ok).toBe(false);
	});

	it('reports a missing route, a missing token and failures without storing anything', async () => {
		expect(await setup(reply(404, {})).gateway.exchange(input)).toEqual(err(OAUTH_NOT_CONFIGURED));
		expect((await setup(reply(200, {})).gateway.exchange(input)).ok).toBe(false);
		expect((await setup(reply(400, { error: 'invalid_grant' })).gateway.exchange(input)).ok).toBe(
			false
		);
		expect((await setup(reply(200, {}), false).gateway.exchange(input)).ok).toBe(false);
	});
});

describe('oauthRouteGateway defaults and timeouts', () => {
	it('uses the browser defaults when no deps are given', async () => {
		const fetchMock = vi.fn(async () => reply(200, { clientId: '42' }));
		vi.stubGlobal('fetch', fetchMock);
		try {
			const gateway = oauthRouteGateway();
			expect(await gateway.read()).toEqual(ok({ clientId: '42' }));
			expect(fetchMock).toHaveBeenCalledOnce();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('names a timeout honestly', async () => {
		const { gateway } = setup(new DOMException('slow', 'TimeoutError'));
		expect(await gateway.read()).toEqual(
			err('The OAuth route did not answer in time. Try again later.')
		);
	});
});
