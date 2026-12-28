// SPDX-License-Identifier: Apache-2.0
/**
 * Phase-0 probe: does POST https://intervals.icu/api/oauth/token send CORS headers?
 *
 * Rules (proposals/intervals-oauth-connect/probes/README.md):
 * - Fake codes and fake client IDs only — never a real authorization code, token or secret.
 * - Record response *shapes* (status, header names, JSON field names, OAuth error codes),
 *   never values that could be sensitive.
 *
 * Run: node probe-token-endpoint.mjs
 */

const TOKEN_URL = 'https://intervals.icu/api/oauth/token';
// Fake values only. The Origin simulates a browser SPA calling cross-origin.
const FAKE_ORIGIN = 'https://probe.invalid';
const form = new URLSearchParams({
	grant_type: 'authorization_code',
	client_id: 'probe-fake-client-id',
	code: 'probe-fake-code',
	code_verifier: 'probe-fake-verifier-0123456789abcdefghij',
	redirect_uri: `${FAKE_ORIGIN}/settings/intervals/callback`
});

/** Print status, CORS-relevant headers and the body *shape* (keys / OAuth error code). */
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
	console.log('all header names:', Object.keys(headers).sort().join(', '));

	const text = await response.text();
	let shape = '(empty body)';
	try {
		const parsed = JSON.parse(text);
		if (parsed && typeof parsed === 'object') {
			const keys = Object.keys(parsed);
			shape = `JSON object, top-level keys: ${keys.join(', ')}`;
			// Standard OAuth error codes are safe to record; anything else stays a shape.
			if (typeof parsed.error === 'string') shape += `; error code: ${parsed.error}`;
			if (typeof parsed.error_description === 'string')
				shape += `; error_description present (${parsed.error_description.length} chars, not recorded)`;
		} else {
			shape = `JSON ${Array.isArray(parsed) ? 'array' : typeof parsed}`;
		}
	} catch {
		shape = `non-JSON body, ${text.length} chars (not recorded)`;
	}
	console.log('body shape:', shape);
}

async function main() {
	console.log('Probe: intervals.icu OAuth token endpoint CORS behavior');
	console.log(`target: ${TOKEN_URL}`);
	console.log(`simulated browser origin: ${FAKE_ORIGIN} (fake)`);
	console.log(`time: ${new Date().toISOString()}`);

	// 1. CORS preflight, as a browser would send before the POST.
	try {
		const preflight = await fetch(TOKEN_URL, {
			method: 'OPTIONS',
			headers: {
				Origin: FAKE_ORIGIN,
				'Access-Control-Request-Method': 'POST',
				'Access-Control-Request-Headers': 'content-type'
			},
			redirect: 'manual'
		});
		await describe('OPTIONS preflight (browser CORS check)', preflight);
	} catch (cause) {
		console.log(`\n=== OPTIONS preflight ===\nrequest failed: ${String(cause)}`);
	}

	// 2. The actual POST with a fake code, as a browser SPA would send it.
	try {
		const post = await fetch(TOKEN_URL, {
			method: 'POST',
			headers: {
				Origin: FAKE_ORIGIN,
				'Content-Type': 'application/x-www-form-urlencoded',
				Accept: 'application/json'
			},
			body: form.toString(),
			redirect: 'manual'
		});
		await describe('POST with fake code + Origin header', post);
	} catch (cause) {
		console.log(`\n=== POST ===\nrequest failed: ${String(cause)}`);
	}

	// 3. The same POST without an Origin header (server-to-server shape, for comparison).
	try {
		const postNoOrigin = await fetch(TOKEN_URL, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				Accept: 'application/json'
			},
			body: form.toString(),
			redirect: 'manual'
		});
		await describe('POST with fake code, no Origin header (server-to-server shape)', postNoOrigin);
	} catch (cause) {
		console.log(`\n=== POST (no Origin) ===\nrequest failed: ${String(cause)}`);
	}

	console.log('\n=== verdict ===');
	console.log(
		'If the OPTIONS/POST responses above show no access-control-allow-origin header,' +
			' a browser SPA cannot call this endpoint cross-origin: the same-origin exchange' +
			' route (option C) is required. Recorded per phase 0 of IMPLEMENTATION.md.'
	);
}

main().catch((cause) => {
	console.error('probe crashed:', String(cause));
	process.exitCode = 1;
});
