// SPDX-License-Identifier: Apache-2.0
/**
 * @file Chooses who answers: nobody during a ride, a stand-in without a key, and else Mistral.
 */

import { err } from '$lib/shared-kernel/types';
import type { AiKeyStore, RideInProgress, ToolGateway } from '../../domain/ports';
import type { MistralDeps } from './mistral';
import { gateway as unconfigured } from './llm-gateway';

/** What the provider gateway needs: transport, the ride signal and the key store. */
export type ProviderDeps = MistralDeps & Readonly<{ riding: RideInProgress; store: AiKeyStore }>;

/**
 * The one gateway composition binds. It refuses every request during a ride before any
 * network I/O, falls back to the unconfigured stub while no key is saved, and otherwise
 * streams from Mistral. The Mistral transport loads only on the first real request, so
 * the app shell never pulls it in.
 */
export function providerGateway(deps: ProviderDeps): ToolGateway {
	return {
		/** Passes the chat to the chosen AI service, piece by piece. */
		async *stream(messages, tools, signal) {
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
				yield* unconfigured.stream(messages, tools);
				return;
			}
			const { mistralToolGateway } = await import('./mistral');
			yield* mistralToolGateway(stored.value, deps).stream(messages, tools, signal);
		}
	};
}
