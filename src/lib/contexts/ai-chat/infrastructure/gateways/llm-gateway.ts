// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import type { LlmGateway } from '../../domain/ports';
/** The production gateway while no AI provider is enabled: it reports why nothing was sent. */
export const gateway: LlmGateway = {
	/** No provider is configured. Report the blocking condition without a network request or fake reply. */
	async *stream(prompt) {
		if (globalThis.navigator?.onLine === false) yield err('Unavailable offline.');
		else if (new TextEncoder().encode(prompt).length > 16384) yield err('Request exceeds 16 KB.');
		else yield err('No AI provider enabled. Nothing was sent.');
	}
};
