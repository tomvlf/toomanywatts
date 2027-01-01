// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { type AiModelCatalog } from '../../domain/ports';
import { memoryAiKeyStore, memoryAiModelCatalog } from '../../domain/memory';
import '../../domain/events';
import { ChooseAiModel, ConnectAiProvider, DisconnectAiProvider } from './ConnectAiProvider';

const catalog = (models: readonly string[] | Error): AiModelCatalog => ({
	list: async () => (models instanceof Error ? err(models.message) : ok(models))
});

function deps(overrides: Partial<Parameters<typeof ConnectAiProvider>[0]> = {}) {
	const bus = new EventBus();
	const store = memoryAiKeyStore();
	const events: string[] = [];
	bus.on('AiConnected', () => events.push('connected'));
	bus.on('AiDisconnected', () => events.push('disconnected'));
	return {
		bus,
		store,
		events,
		deps: {
			store,
			catalog: memoryAiModelCatalog(['mistral-large-latest', 'mistral-small-latest']),
			clock: fixedClock(1_700_000_000_000),
			riding: () => false,
			bus,
			...overrides
		}
	};
}

it('refuses to connect during a ride, before contacting Mistral', async () => {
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
	expect(await ConnectAiProvider(d)('key', 'mistral-large-latest')).toEqual(
		err('AI waits until the ride ends.')
	);
	expect(asked).toBe(false);
});

it('refuses a malformed key before any request', async () => {
	const { deps: d, store } = deps();
	expect((await ConnectAiProvider(d)('')).ok).toBe(false);
	expect((await ConnectAiProvider(d)('x'.repeat(201))).ok).toBe(false);
	expect(store.read()).toEqual(ok(null));
});

it('propagates a refused key and stores nothing', async () => {
	const { deps: d, store } = deps({ catalog: catalog(new Error('Mistral refused the API key.')) });
	expect(await ConnectAiProvider(d)('bad-key', 'mistral-large-latest')).toEqual(
		err('Mistral refused the API key.')
	);
	expect(store.read()).toEqual(ok(null));
});

it('refuses a model the key may not use', async () => {
	const { deps: d, store } = deps();
	expect(await ConnectAiProvider(d)('good-key', 'not-a-model')).toEqual(
		err('That model is not available to this key. Pick one Mistral lists.')
	);
	expect(store.read()).toEqual(ok(null));
});

it('stores the key only after Mistral accepts it, and emits the event', async () => {
	const { deps: d, store, events } = deps();
	const result = await ConnectAiProvider(d)('  good-key  ', 'mistral-small-latest');
	expect(result).toEqual(
		ok({
			provider: 'mistral',
			model: 'mistral-small-latest',
			connectedAt: 1_700_000_000_000,
			keyHint: '-key'
		})
	);
	expect(JSON.stringify(result)).not.toContain('good-key');
	const stored = store.read();
	expect(stored.ok && stored.value?.key).toBe('good-key');
	expect(events).toEqual(['connected']);
});

it('defaults to the standard model when none is named', async () => {
	const { deps: d } = deps();
	const result = await ConnectAiProvider(d)('good-key');
	expect(result.ok && result.value.model).toBe('mistral-small-latest');
});

it('disconnects, emits once and keeps working when nothing is connected', () => {
	const { deps: d, store, events } = deps();
	expect(DisconnectAiProvider(d)()).toEqual(ok(undefined));
	expect(events).toEqual([]);
	expect(
		store.write({
			provider: 'mistral',
			model: 'm',
			connectedAt: 1,
			keyHint: 'k',
			key: 'k'
		})
	).toEqual(ok(undefined));
	expect(DisconnectAiProvider(d)()).toEqual(ok(undefined));
	expect(events).toEqual(['disconnected']);
	expect(store.read()).toEqual(ok(null));
});

it('changes model only on an existing link and only to one the key may use', async () => {
	const { deps: d, store } = deps();
	expect(await ChooseAiModel(d)('mistral-small-latest')).toEqual(
		err('Connect a Mistral key first.')
	);
	await ConnectAiProvider(d)('good-key', 'mistral-large-latest');
	expect(await ChooseAiModel(d)('not-a-model')).toEqual(
		err('That model is not available to this key. Pick one Mistral lists.')
	);
	const changed = await ChooseAiModel(d)('mistral-small-latest');
	expect(changed.ok && changed.value.model).toBe('mistral-small-latest');
	const after = store.read();
	expect(after.ok && after.value?.model).toBe('mistral-small-latest');
	const riding = { ...d, riding: () => true };
	expect(await ChooseAiModel(riding)('mistral-small-latest')).toEqual(
		err('AI waits until the ride ends.')
	);
});
