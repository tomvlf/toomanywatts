// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { type AiKeyStore } from '../../domain/ports';
import { memoryAiKeyStore } from '../../domain/memory';
import type { ChatMessage, StoredAiConnection } from '../../domain/model';
import { providerGateway, type ProviderDeps } from './provider';

const connection: StoredAiConnection = {
	provider: 'mistral',
	model: 'mistral-large-latest',
	connectedAt: 1_700_000_000_000,
	keyHint: 'ghij',
	key: 'secret-key'
};

const messages: readonly ChatMessage[] = [{ role: 'user', content: 'Why?' }];

function deps(store: AiKeyStore, riding: () => boolean, fetch?: ProviderDeps['fetch']) {
	const calls: string[] = [];
	const record: ProviderDeps['fetch'] = async (url, init) => {
		calls.push(url);
		return fetch ? fetch(url, init) : new Response('data: [DONE]\n\n', { status: 200 });
	};
	const resolved: ProviderDeps = {
		store,
		riding,
		online: () => true,
		fetch: record
	};
	return { deps: resolved, calls };
}

async function collect(gateway: ReturnType<typeof providerGateway>) {
	const parts = [];
	for await (const part of gateway.stream(messages, [])) parts.push(part);
	return parts;
}

it('refuses every request during a ride, before any network I/O', async () => {
	const { deps: d, calls } = deps(memoryAiKeyStore(connection), () => true);
	expect(await collect(providerGateway(d))).toEqual([err('AI is unavailable during a ride.')]);
	expect(calls).toHaveLength(0);
});

it('reports when no key is saved, without a network request', async () => {
	const { deps: d, calls } = deps(memoryAiKeyStore(null), () => false);
	expect(await collect(providerGateway(d))).toEqual([
		err('No AI provider enabled. Nothing was sent.')
	]);
	expect(calls).toHaveLength(0);
});

it('propagates a store failure instead of guessing', async () => {
	const broken: AiKeyStore = {
		read: () => err('AI settings are unavailable: no local storage.'),
		write: () => err('nope'),
		clear: () => err('nope')
	};
	const { deps: d } = deps(broken, () => false);
	expect(await collect(providerGateway(d))).toEqual([
		err('AI settings are unavailable: no local storage.')
	]);
});

it('streams from Mistral once a key is saved', async () => {
	const encoder = new TextEncoder();
	const fetch: ProviderDeps['fetch'] = async () =>
		new Response(
			new ReadableStream({
				start(controller) {
					controller.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({ choices: [{ delta: { content: 'hi' } }] })}\n\n`
						)
					);
					controller.enqueue(encoder.encode('data: [DONE]\n\n'));
					controller.close();
				}
			}),
			{ status: 200 }
		);
	const { deps: d, calls } = deps(memoryAiKeyStore(connection), () => false, fetch);
	expect(await collect(providerGateway(d))).toEqual([ok({ kind: 'text', text: 'hi' })]);
	expect(calls).toHaveLength(1);
	expect(calls[0]).toContain('https://api.mistral.ai');
});
