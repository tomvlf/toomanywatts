// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import type { AiKeyStore, LlmGateway, RideInProgress } from '../../domain/ports';
import type { MistralDeps } from './mistral';
import { gateway as unconfigured } from './llm-gateway';

/** What the provider gateway needs: transport, the ride signal and the key store. */
export type ProviderDeps = MistralDeps &
	Readonly<{ riding: RideInProgress; store: AiKeyStore }>;

/**
 * The one gateway composition binds. It refuses every request during a ride before any
 * network I/O, falls back to the unconfigured stub while no key is saved, and otherwise
 * streams from Mistral. The Mistral transport loads only on the first real request, so
 * the app shell never pulls it in.
 */
export function providerGateway(deps: ProviderDeps): LlmGateway {
	return {
		async *stream(prompt) {
			if (deps.riding()) {
				yield err('AI is unavailable during a ride.');
				return;
			}
			const stored = deps.store.read();
			if (!stored.ok) {
				yield stored;
				return;
			}
			if (!stored.value) {
				yield* unconfigured.stream(prompt);
				return;
			}
			const { mistralGateway } = await import('./mistral');
			yield* mistralGateway(stored.value, deps).stream(prompt);
		}
	};
}
