// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryAiKeyStore, memoryAiModelCatalog } from '../../domain/memory';
import { ListAiModels } from './ListAiModels';

function deps(overrides: Partial<Parameters<typeof ListAiModels>[0]> = {}) {
	const store = memoryAiKeyStore();
	return {
		store,
		deps: {
			store,
			catalog: memoryAiModelCatalog(['mistral-large-latest', 'mistral-small-latest']),
			riding: () => false,
			...overrides
		}
	};
}

it('refuses to list models during a ride, before contacting Mistral', async () => {
	let asked = false;
	const { deps: d } = deps({
		riding: () => true,
		catalog: {
			list: async () => {
				asked = true;
				return ok([]);
			}
		}
	});
	expect(await ListAiModels(d)('some-key')).toEqual(err('AI waits until the ride ends.'));
	expect(asked).toBe(false);
});

it('lists models for a raw key without storing it', async () => {
	const { deps: d, store } = deps();
	const result = await ListAiModels(d)('  good-key  ');
	expect(result).toEqual(ok(['mistral-large-latest', 'mistral-small-latest']));
	// Nothing is saved: listing is read-only.
	expect(store.read()).toEqual(ok(null));
});

it('refuses a malformed raw key before any request', async () => {
	const { deps: d } = deps();
	expect((await ListAiModels(d)('')).ok).toBe(false);
	expect((await ListAiModels(d)('x'.repeat(201))).ok).toBe(false);
});

it('lists models for the saved key when no key is given', async () => {
	const { deps: d, store } = deps();
	store.write({
		provider: 'mistral',
		model: 'mistral-small-latest',
		connectedAt: 1,
		keyHint: '-key',
		key: 'saved-key'
	});
	const result = await ListAiModels(d)();
	expect(result).toEqual(ok(['mistral-large-latest', 'mistral-small-latest']));
});

it('refuses when no key is saved and none is given', async () => {
	const { deps: d } = deps();
	expect(await ListAiModels(d)()).toEqual(err('Connect a Mistral key first.'));
});

it('propagates a catalog failure', async () => {
	const { deps: d } = deps({
		catalog: { list: async () => err('Mistral refused the API key.') }
	});
	expect(await ListAiModels(d)('bad-key')).toEqual(err('Mistral refused the API key.'));
});
