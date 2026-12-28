// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { browserOAuthPkce } from './pkce';

describe('browserOAuthPkce', () => {
	it('matches the RFC 7636 appendix B test vector', async () => {
		// The RFC's own example: this verifier must produce exactly this challenge.
		const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
		const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
		const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
		expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
	});

	it('generates a fresh verifier, state and matching S256 challenge per attempt', async () => {
		const pkce = browserOAuthPkce();
		const first = await pkce.generate();
		const second = await pkce.generate();
		expect(first.verifier).not.toBe(second.verifier);
		expect(first.state).not.toBe(second.state);
		// Verifier: 86 base64url chars from 64 random bytes, inside the RFC's 43–128.
		expect(first.verifier).toMatch(/^[A-Za-z0-9\-_]{43,128}$/);
		expect(first.state).toMatch(/^[A-Za-z0-9\-_]{43,128}$/);
		// The challenge is the base64url SHA-256 of the verifier, without padding.
		const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(first.verifier));
		const expected = btoa(String.fromCharCode(...new Uint8Array(digest)))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
		expect(first.challenge).toBe(expected);
		expect(first.challenge).not.toContain('=');
	});
});
