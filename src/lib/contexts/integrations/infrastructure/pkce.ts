// SPDX-License-Identifier: Apache-2.0
/**
 * @file Generates the PKCE pair and CSRF state for one OAuth connect attempt, with the
 * browser's own crypto. Verifier: 64 random bytes as base64url (86 chars, inside the
 * 43–128 the RFC allows). Challenge: SHA-256 of the verifier, base64url without padding.
 */

import type { OAuthPkcePair } from '../domain/model';
import type { OAuthPkce } from '../domain/ports';

/** Base64url without padding, as PKCE and the RFC require. */
function base64url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The production generator: fresh random values per attempt, never reused. */
export function browserOAuthPkce(): OAuthPkce {
	return {
		/** A fresh state, verifier and S256 challenge. */
		async generate(): Promise<OAuthPkcePair> {
			const random = new Uint8Array(64);
			crypto.getRandomValues(random);
			const verifier = base64url(random);
			const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
			const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
			return { state, verifier, challenge: base64url(new Uint8Array(digest)) };
		}
	};
}
