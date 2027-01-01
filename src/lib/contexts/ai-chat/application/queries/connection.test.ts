// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { type AiKeyStore } from '../../domain/ports';
import { memoryAiKeyStore } from '../../domain/memory';
import { readAiConnection } from './connection';

const stored = {
	provider: 'mistral' as const,
	model: 'mistral-large-latest',
	connectedAt: 1_700_000_000_000,
	keyHint: 'ghij',
	key: 'secret-key'
};

it('reads null while nothing is connected', () => {
	expect(readAiConnection(memoryAiKeyStore())()).toEqual(ok(null));
});

it('strips the key from what pages see', () => {
	const read = readAiConnection(memoryAiKeyStore(stored))();
	expect(read).toEqual(
		ok({
			provider: 'mistral',
			model: 'mistral-large-latest',
			connectedAt: 1_700_000_000_000,
			keyHint: 'ghij'
		})
	);
	expect(JSON.stringify(read)).not.toContain('secret-key');
});

it('propagates a store failure', () => {
	const broken: AiKeyStore = {
		read: () => err('AI settings are unavailable: no local storage.'),
		write: () => err('nope'),
		clear: () => err('nope')
	};
	expect(readAiConnection(broken)()).toEqual(err('AI settings are unavailable: no local storage.'));
});
