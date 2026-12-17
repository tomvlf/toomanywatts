// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { INTERVALS_API, INTERVALS_ORIGIN, externalId, localActivityId } from './model';

describe('Intervals.icu identity', () => {
	it('talks to one HTTPS origin', () => {
		expect(new URL(INTERVALS_API).origin).toBe(INTERVALS_ORIGIN);
		expect(INTERVALS_ORIGIN.startsWith('https://')).toBe(true);
	});

	it('round-trips a local activity ID through the external ID', () => {
		expect(externalId('ride-7')).toBe('toomanywatts:ride-7');
		expect(localActivityId(externalId('ride-7'))).toBe('ride-7');
	});

	it('ignores external IDs from other sources', () => {
		expect(localActivityId('garmin:123')).toBeNull();
		expect(localActivityId('toomanywatts:')).toBeNull();
		expect(localActivityId(null)).toBeNull();
		expect(localActivityId(undefined)).toBeNull();
	});
});

describe('API keys', () => {
	it('trims a pasted key and keeps a hint of its end', async () => {
		const { parseApiKey, keyHint } = await import('./model');
		expect(parseApiKey('  abc123xyz \n')).toEqual({ ok: true, value: 'abc123xyz' });
		expect(keyHint('abc123xyz')).toBe('3xyz');
	});

	it('refuses empty, spaced or oversized keys before anything is sent', async () => {
		const { parseApiKey } = await import('./model');
		expect(parseApiKey('   ').ok).toBe(false);
		expect(parseApiKey('two words').ok).toBe(false);
		expect(parseApiKey('x'.repeat(201)).ok).toBe(false);
	});
});
