// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isCredentialField } from './backup-codec';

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
