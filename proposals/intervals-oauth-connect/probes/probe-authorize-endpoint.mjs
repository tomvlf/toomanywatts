// SPDX-License-Identifier: Apache-2.0
/**
 * Phase-0 probe: how does GET https://intervals.icu/oauth/authorize respond to a
 * well-formed request with a FAKE client_id?
 *
 * Rules (proposals/intervals-oauth-connect/probes/README.md):
 * - Fake client ID, fake state, fake challenge only.
 * - Record response *shapes* (status, redirect target shape, content type), never values
 *   that could be sensitive. Redirects are NOT followed (redirect: 'manual').
 *
 * Run: node probe-authorize-endpoint.mjs
 */

const AUTHORIZE_URL = 'https://intervals.icu/oauth/authorize';
const FAKE_ORIGIN = 'https://probe.invalid';

// A syntactically valid PKCE S256 challenge for a fake verifier (shape check only).
const fakeVerifier = 'probe-fake-verifier-0123456789abcdefghij0123456789';
const encoder = new TextEncoder();
const digest = await crypto.subtle.digest('SHA-256', encoder.encode(fakeVerifier));
const fakeChallenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
	.replace(/\+/g, '-')
	.replace(/\//g, '_')
	.replace(/=+$/, '');

const params = new URLSearchParams({
	response_type: 'code',
	client_id: 'probe-fake-client-id',
	redirect_uri: `${FAKE_ORIGIN}/settings/intervals/callback`,
	// Scope strings per the forum: ACTIVITY, WELLNESS, CALENDAR, LIBRARY, SETTINGS, CHATS
	// with :READ / :WRITE variants. This probe tests the format the app intends to use.
	scope: 'ACTIVITY:READ ACTIVITY:WRITE WELLNESS:READ CALENDAR:READ SETTINGS:READ',
	state: 'probe-fake-state',
	code_challenge: fakeChallenge,
	code_challenge_method: 'S256'
});

async function main() {
	console.log('Probe: intervals.icu OAuth authorize endpoint behavior');
	console.log(`target: ${AUTHORIZE_URL}`);
	console.log(`query (all values fake): ${params.toString()}`);
	console.log(`fake S256 challenge shape: ${fakeChallenge.length} chars, base64url no padding`);
	console.log(`time: ${new Date().toISOString()}`);

	try {
		const response = await fetch(`${AUTHORIZE_URL}?${params.toString()}`, {
			method: 'GET',
			headers: { Accept: 'text/html,application/json' },
			redirect: 'manual'
		});
		console.log('\n=== GET authorize (fake client_id, redirect not followed) ===');
		console.log(`status: ${response.status} ${response.statusText}`);
		const headers = {};
		response.headers.forEach((value, key) => {
			headers[key] = value;
		});
		console.log('header names:', Object.keys(headers).sort().join(', '));
		const location = headers['location'];
		if (location) {
			// Record only the shape of the redirect target: scheme+host and which query
			// keys it carries. Query values can hold codes — never record them.
			try {
				const url = new URL(location);
				console.log(`location shape: ${url.origin}${url.pathname}`);
				console.log(`location query keys: ${[...url.searchParams.keys()].join(', ') || '(none)'}`);
			} catch {
				console.log('location: present but not a parseable absolute URL (not recorded)');
			}
		} else {
			console.log('location: (none)');
		}
		console.log('content-type:', headers['content-type'] ?? '(none)');
		const text = await response.text();
		let shape = `(empty body)`;
		try {
			const parsed = JSON.parse(text);
			shape =
				parsed && typeof parsed === 'object'
					? `JSON object, top-level keys: ${Object.keys(parsed).join(', ')}`
					: `JSON ${Array.isArray(parsed) ? 'array' : typeof parsed}`;
		} catch {
			shape = `non-JSON body (HTML or text), ${text.length} chars; ` +
				`/login|signin|error/i test: ${/login|signin|error/i.test(text) ? 'matches' : 'no match'} (body not recorded)`;
		}
		console.log('body shape:', shape);
	} catch (cause) {
		console.log(`\nrequest failed: ${String(cause)}`);
	}

	console.log('\n=== notes ===');
	console.log(
		 '- A fake client_id is expected to be rejected; the interesting shapes are the' +
			' status code, whether it redirects to a login page, and the error body shape.' +
			' The exact accepted scope format is confirmed separately in phase 0 step 3' +
			' (owner, with a real registered app).'
	);
}

main().catch((cause) => {
	console.error('probe crashed:', String(cause));
	process.exitCode = 1;
});
