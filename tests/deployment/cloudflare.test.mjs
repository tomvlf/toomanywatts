// SPDX-License-Identifier: Apache-2.0
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import config from '../../cloudflare.config.ts';
import handler from '../../worker/index.ts';

/** @param {string} file */
const read = (file) => readFileSync(`build/${file}`, 'utf8');

test('Cloudflare serves the same CSP as nginx for both built pages', () => {
	const nginx = read('.csp.conf').match(/^add_header Content-Security-Policy "(.*)" always;\n$/);
	assert.ok(nginx);
	const headers = read('_headers');
	assert.ok(headers.includes(`  Content-Security-Policy: ${nginx[1]}\n`));
	for (const page of ['index', 'privacy']) {
		const html = read(`${page}.html`);
		const bootstrap = html.match(/src="[^"]*\/(bootstrap-[^"]+\.js)" integrity="sha256-([^"]+)"/);
		assert.ok(bootstrap, `missing ${page} bootstrap`);
		const hash = createHash('sha256').update(read(bootstrap[1])).digest('base64');
		assert.equal(bootstrap[2], hash);
		assert.ok(nginx[1].includes(`'sha256-${hash}'`));
	}
});

test('Cloudflare gets security and immutable-cache headers without exposing nginx configuration', () => {
	const headers = read('_headers');
	assert.match(headers, /^\/\*\n/m);
	assert.match(headers, /^ {2}X-Content-Type-Options: nosniff$/m);
	assert.match(headers, /^ {2}Referrer-Policy: no-referrer$/m);
	assert.match(headers, /^ {2}Strict-Transport-Security: max-age=31536000$/m);
	assert.match(
		headers,
		/^ {2}Permissions-Policy: bluetooth=\(self\), serial=\(self\), geolocation=\(self\)$/m
	);
	assert.match(
		headers,
		/^\/_app\/immutable\/\*\n {2}Cache-Control: public, max-age=31536000, immutable$/m
	);
	assert.match(read('.assetsignore'), /^\.csp\.conf$/m);
});

test('Cloudflare deployment disables preview endpoints and clears old NEL policies', () => {
	assert.equal(config.worker.workersDev, false);
	assert.equal(config.worker.previewUrls, false);
	assert.match(read('_headers'), /^ {2}NEL: \{"max_age":0\}$/m);
});

// --- Phase 3: the optional same-origin OAuth routes (worker/index.ts) ---

/** Calls the Worker entry with a mock environment; upstream fetch is stubbed per test. */
/** @param {Request} request @param {{ INTERVALS_CLIENT_ID?: string }} [envOver] */
const call = (request, envOver = {}) =>
	handler.fetch(request, {
		ASSETS: { fetch: async () => new Response('spa', { status: 200 }) },
		INTERVALS_CLIENT_ID: '42',
		...envOver
	});

/** @param {string} path @param {RequestInit} [init] */
const appUrl = (path, init) =>
	new Request(`https://app.example${path}`, {
		...init,
		headers: { origin: 'https://app.example', ...init?.headers }
	});
/** A whole sign-in request from the app itself. */
const SIGN_IN = JSON.stringify({
	code: 'x',
	code_verifier: 'y',
	redirect_uri: 'https://app.example/cb'
});

/** Stubs the upstream fetch for one test; returns the recorded calls. */
/** @param {Response | Error} answer */
const stubUpstream = (answer) => {
	const original = globalThis.fetch;
	/** @type {{ url: string, init: RequestInit }[]} */
	const calls = [];
	globalThis.fetch = async (url, init) => {
		calls.push({ url: String(url), init: init ?? {} });
		if (answer instanceof Error) throw answer;
		return answer;
	};
	return {
		calls,
		restore: () => {
			globalThis.fetch = original;
		}
	};
};

test('OAuth config route returns the public client id from env with no-store', async () => {
	const response = await call(appUrl('/api/intervals-oauth/config'));
	assert.equal(response.status, 200);
	assert.equal(response.headers.get('cache-control'), 'no-store');
	assert.equal(response.headers.get('content-type'), 'application/json');
	assert.deepEqual(await response.json(), { clientId: '42' });
});

test('OAuth routes answer 404 when the env var is unset (deployment without the route)', async () => {
	const stub = stubUpstream(new Error('must not be called'));
	try {
		const config = await call(appUrl('/api/intervals-oauth/config'), {
			INTERVALS_CLIENT_ID: undefined
		});
		assert.equal(config.status, 404);
		const exchange = await call(
			appUrl('/api/intervals-oauth/exchange', { method: 'POST', body: '{}' }),
			{ INTERVALS_CLIENT_ID: undefined }
		);
		assert.equal(exchange.status, 404);
		assert.equal(stub.calls.length, 0);
	} finally {
		stub.restore();
	}
});

test('OAuth routes refuse other methods and unknown api paths', async () => {
	assert.equal((await call(appUrl('/api/intervals-oauth/exchange'))).status, 405);
	assert.equal((await call(appUrl('/api/intervals-oauth/config', { method: 'POST' }))).status, 405);
	assert.equal((await call(appUrl('/api/intervals-oauth/other'))).status, 404);
});

test('every other request passes through to the static assets', async () => {
	let asked = false;
	const response = await handler.fetch(appUrl('/some/page'), {
		INTERVALS_CLIENT_ID: '42',
		ASSETS: {
			fetch: async () => {
				asked = true;
				return new Response('spa');
			}
		}
	});
	assert.ok(asked);
	assert.equal(await response.text(), 'spa');
});

test('exchange forwards the code server-to-server with the env client id and a browser UA', async () => {
	const stub = stubUpstream(
		new Response(JSON.stringify({ access_token: 'test-token-never-real', token_type: 'Bearer' }), {
			status: 200,
			headers: { 'content-type': 'application/json' }
		})
	);
	try {
		const response = await call(
			appUrl('/api/intervals-oauth/exchange', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					code: 'code-1',
					code_verifier: 'verifier-1',
					redirect_uri: 'https://app.example/cb',
					client_id: 'attacker'
				})
			})
		);
		assert.equal(response.status, 200);
		assert.equal(response.headers.get('cache-control'), 'no-store');
		assert.deepEqual(await response.json(), {
			access_token: 'test-token-never-real',
			token_type: 'Bearer'
		});
		assert.equal(stub.calls.length, 1);
		const { url, init } = stub.calls[0];
		assert.equal(url, 'https://intervals.icu/api/oauth/token');
		const sent = new URLSearchParams(String(init.body));
		// The client id comes from the environment, never from the request body.
		assert.equal(sent.get('client_id'), '42');
		assert.equal(sent.get('code'), 'code-1');
		assert.equal(sent.get('code_verifier'), 'verifier-1');
		assert.equal(sent.get('redirect_uri'), 'https://app.example/cb');
		const upstreamHeaders = new Headers(init.headers);
		assert.match(upstreamHeaders.get('user-agent') ?? '', /Mozilla/);
	} finally {
		stub.restore();
	}
});

test('exchange sanitizes upstream errors and never forwards their bodies', async () => {
	const badRequest = stubUpstream(
		new Response(JSON.stringify({ error: 'NumberFormatException at com.example.Foo' }), {
			status: 400
		})
	);
	try {
		const response = await call(
			appUrl('/api/intervals-oauth/exchange', {
				method: 'POST',
				body: SIGN_IN
			})
		);
		assert.equal(response.status, 400);
		const text = await response.text();
		assert.ok(!text.includes('NumberFormatException'));
		assert.ok(text.includes('start the connection again'));
	} finally {
		badRequest.restore();
	}
	const limited = stubUpstream(new Response('upstream secret body', { status: 429 }));
	try {
		const response = await call(
			appUrl('/api/intervals-oauth/exchange', { method: 'POST', body: SIGN_IN })
		);
		assert.equal(response.status, 429);
		const text = await response.text();
		assert.ok(!text.includes('upstream secret body'));
		assert.ok(text.includes('limiting requests'));
	} finally {
		limited.restore();
	}
});

test('exchange caps the request body and reports an unreachable upstream', async () => {
	const stub = stubUpstream(new Error('network down'));
	try {
		const big = await call(
			appUrl('/api/intervals-oauth/exchange', {
				method: 'POST',
				body: JSON.stringify({ code: 'x'.repeat(5000) })
			})
		);
		assert.equal(big.status, 413);
		assert.equal(stub.calls.length, 0);
		const down = await call(
			appUrl('/api/intervals-oauth/exchange', { method: 'POST', body: SIGN_IN })
		);
		assert.equal(down.status, 502);
		assert.ok((await down.text()).includes('could not be reached'));
	} finally {
		stub.restore();
	}
});

test('exchange answers only the app itself, and only a request it can read', async () => {
	const stub = stubUpstream(new Error('must not be called'));
	/** @param {string} body @param {Record<string, string>} [headers] */
	const ask = async (body, headers = {}) =>
		(await call(appUrl('/api/intervals-oauth/exchange', { method: 'POST', body, headers }))).status;
	try {
		for (const body of ['null', '[]', '7', 'x', '', '{}']) assert.equal(await ask(body), 400, body);
		assert.equal(await ask(SIGN_IN.replace('app.example', 'elsewhere.example')), 400);
		assert.equal(await ask(SIGN_IN, { origin: 'https://elsewhere.example' }), 403);
		assert.equal(stub.calls.length, 0);
	} finally {
		stub.restore();
	}
});

test('exchange stops reading a body that is too large', async () => {
	let sent = 0;
	const endless = new ReadableStream({
		pull(controller) {
			sent += 1024;
			controller.enqueue(new Uint8Array(1024).fill(120));
		}
	});
	/** Node asks for `duplex` with a stream; the DOM types do not know it yet. */
	const init = { method: 'POST', body: endless, duplex: 'half' };
	const request = appUrl('/api/intervals-oauth/exchange', init);
	assert.equal((await call(request)).status, 413);
	assert.ok(sent < 20_000);
});

test('a missing app file is gone, not the start page for a year', async () => {
	/** @param {string} path @param {string} type */
	const ask = (path, type) =>
		handler.fetch(appUrl(path), {
			ASSETS: {
				fetch: async () =>
					new Response('x', {
						headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' }
					})
			}
		});
	const gone = await ask('/_app/immutable/chunks/old.js', 'text/html; charset=utf-8');
	assert.equal(gone.status, 404);
	assert.equal(gone.headers.get('cache-control'), 'no-store');
	assert.equal((await ask('/_app/immutable/chunks/new.js', 'text/javascript')).status, 200);
	assert.equal((await ask('/library', 'text/html')).status, 200);
});
