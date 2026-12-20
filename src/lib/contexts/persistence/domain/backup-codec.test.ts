// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isCredentialField, looksLikeSecret } from './backup-codec';

it('matches credential field names despite casing or separators', () => {
	for (const key of [
		'apiKey',
		'API_KEY',
		'api-key',
		'Authorization',
		'access_token',
		'RefreshToken',
		'bearer-token',
		'byok',
		'theApiKey'
	])
		expect(isCredentialField(key)).toBe(true);
});

it('does not match ordinary field names', () => {
	for (const key of ['id', 'name', 'power', 'bytes', 'sha256', 'checksum', 'exportedAt', 'key'])
		expect(isCredentialField(key)).toBe(false);
});

it('flags high-entropy strings as likely secrets', () => {
	// A realistic API key shape: mixed case, digits, symbols, no recognizable pattern.
	expect(looksLikeSecret('sk-ant-api03-X7kQ9mW2nR4tY6uB8vC1dF5gH0jK3lM9nP4qR7sT2vW') ).toBe(true);
	expect(looksLikeSecret('x7Kq9mW2nR4tY6uB8vC1dF5gH0jK3lM9nP4qR7sT2vW6yB8nM1qA4zC7') ).toBe(true);
});

it('does not flag UUIDs, ISO timestamps, or short strings', () => {
	expect(looksLikeSecret('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe(false);
	expect(looksLikeSecret('2026-12-20T10:30:00.000Z')).toBe(false);
	expect(looksLikeSecret('short')).toBe(false);
	expect(looksLikeSecret('')).toBe(false);
});

it('does not flag low-entropy strings', () => {
	// Repeated characters, simple patterns, and natural language have low entropy.
	expect(looksLikeSecret('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(false);
	expect(looksLikeSecret('abababababababababababababababab')).toBe(false);
	expect(looksLikeSecret('12345678901234567890123456789012')).toBe(false);
	expect(looksLikeSecret('Hello World, this is a normal sentence.')).toBe(false);
	expect(looksLikeSecret('the quick brown fox jumps over the lazy dog')).toBe(false);
});

it('does not flag hex checksums or base64-encoded gzip data', () => {
	// SHA-256 hex caps at log2(16) = 4.0 bits/char; gzip base64 has repeated
	// header bytes that lower entropy. Both are legitimate backup fields.
	expect(
		looksLikeSecret('a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456')
	).toBe(false);
	expect(
		looksLikeSecret('H4sIAAAAAAAAA+3BMQEAAADCoPVPbQwfoAAAAAAAAAAAAAAAAAAAAAP4DeWsAAAQAAA=')
	).toBe(false);
});

it('does not flag non-string values', () => {
	expect(looksLikeSecret(null)).toBe(false);
	expect(looksLikeSecret(undefined)).toBe(false);
	expect(looksLikeSecret(42)).toBe(false);
	expect(looksLikeSecret(true)).toBe(false);
	expect(looksLikeSecret({})).toBe(false);
	expect(looksLikeSecret([])).toBe(false);
});
