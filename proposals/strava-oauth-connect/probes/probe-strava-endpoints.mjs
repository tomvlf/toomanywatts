// SPDX-License-Identifier: Apache-2.0
/**
 * Research probe: which Strava endpoints send CORS headers, so a browser SPA could call
 * them directly? Run for proposals/strava-oauth-connect/README.md §2a.
 *
 * Rules (probes/README.md):
 * - Fake codes, tokens and client IDs only — never a real authorization code, token or secret.
 * - Record response *shapes* (status, header names, JSON field names, error codes),
 *   never values that could be sensitive.
 *
 * Run: node probe-strava-endpoints.mjs
 */

const TOKEN_URL = 'https://www.strava.com/oauth/token';
const ATHLETE_URL = 'https://www.strava.com/api/v3/athlete';
const UPLOADS_URL = 'https://www.strava.com/api/v3/uploads';
const DEAUTHORIZE_URL = 'https://www.strava.com/oauth/deauthorize';
// Fake values only. The Origin simulates a browser SPA calling cross-origin.
const FAKE_ORIGIN = 'https://probe.invalid';

/** Print status, CORS-relevant headers and the body *shape* (keys / error codes). */
async function describe(label, response) {
	console.log(`\n=== ${label} ===`);
	console.log(`status: ${response.status} ${response.statusText}`);
	const headers = {};
	response.headers.forEach((value, key) => {
		headers[key] = value;
	});
	const corsKeys = Object.keys(headers).filter((k) => k.startsWith('access-control-'));
	console.log('access-control-* headers:', corsKeys.length ? corsKeys : '(none)');
	for (const k of corsKeys) console.log(`  ${k}: ${headers[k]}`);
	console.log('content-type:', headers['content-type'] ?? '(none)');

	const text = await response.text();
	let shape;
	try {
		const parsed = JSON.parse(text);
		if (parsed && typeof parsed === 'object') {
			const keys = Object.keys(parsed);
			shape = `JSON object, top-level keys: ${keys.join(', ')}`;
			// Strava error bodies carry enumerated constants, safe to record by name.
			if (typeof parsed.message === 'string') shape += `; message: "${parsed.message}"`;
			if (Array.isArray(parsed.errors)) {
				shape += '; errors[]: ' +
					parsed.errors
						.map((e) => `{resource:${e?.resource}, field:${e?.field}, code:${e?.code}}`)
						.join(' ');
			}
		} else {
			shape = `JSON ${Array.isArray(parsed) ? 'array' : typeof parsed}`;
		}
	} catch {
		shape = `non-JSON body, ${text.length} chars (not recorded)`;
	}
	console.log('body shape:', shape);
}

async function attempt(label, fn) {
	try {
		await describe(label, await fn());
	} catch (cause) {
		console.log(`\n=== ${label} ===\nrequest failed: ${String(cause)}`);
	}
}

const preflight = (url, method, requestHeaders) =>
	fetch(url, {
		method: 'OPTIONS',
		headers: {
			Origin: FAKE_ORIGIN,
			'Access-Control-Request-Method': method,
			'Access-Control-Request-Headers': requestHeaders
		},
		redirect: 'manual'
	});

const formPost = (url, params) =>
	fetch(url, {
		method: 'POST',
		headers: {
			Origin: FAKE_ORIGIN,
			'Content-Type': 'application/x-www-form-urlencoded',
			Accept: 'application/json'
		},
		body: new URLSearchParams(params).toString(),
		redirect: 'manual'
	});

async function main() {
	console.log('Probe: Strava OAuth + API endpoint CORS behavior');
	console.log(`simulated browser origin: ${FAKE_ORIGIN} (fake)`);
	console.log(`time: ${new Date().toISOString()}`);

	await attempt('OPTIONS preflight /oauth/token (content-type)', () =>
		preflight(TOKEN_URL, 'POST', 'content-type')
	);
	await attempt('OPTIONS preflight /oauth/token (authorization,content-type)', () =>
		preflight(TOKEN_URL, 'POST', 'authorization,content-type')
	);
	await attempt('POST /oauth/token grant_type=authorization_code (fake code)', () =>
		formPost(TOKEN_URL, {
			grant_type: 'authorization_code',
			client_id: '99999999',
			client_secret: 'probe-fake-secret',
			code: 'probe-fake-code',
			redirect_uri: `${FAKE_ORIGIN}/settings/strava/callback`
		})
	);
	await attempt('POST /oauth/token grant_type=refresh_token (fake token)', () =>
		formPost(TOKEN_URL, {
			grant_type: 'refresh_token',
			client_id: '99999999',
			client_secret: 'probe-fake-secret',
			refresh_token: 'probe-fake-refresh-token'
		})
	);
	await attempt('GET /api/v3/athlete with fake Bearer + Origin', () =>
		fetch(ATHLETE_URL, {
			headers: { Origin: FAKE_ORIGIN, Authorization: 'Bearer probe-fake-access-token' },
			redirect: 'manual'
		})
	);
	await attempt('OPTIONS preflight /api/v3/athlete (authorization)', () =>
		preflight(ATHLETE_URL, 'GET', 'authorization')
	);
	await attempt('OPTIONS preflight /api/v3/uploads (authorization)', () =>
		preflight(UPLOADS_URL, 'POST', 'authorization')
	);
	await attempt('POST /oauth/deauthorize (fake token)', () =>
		formPost(DEAUTHORIZE_URL, { access_token: 'probe-fake-access-token' })
	);

	console.log('\n=== verdict ===');
	console.log(
		'If the responses above show access-control-allow-origin on both preflight and actual' +
			' requests (including the authorization header), a browser SPA can call these' +
			' endpoints directly cross-origin today. The client_secret requirement still' +
			' keeps the code exchange and refresh server-side (see README §4).'
	);
}

main().catch((cause) => {
	console.error('probe crashed:', String(cause));
	process.exitCode = 1;
});
