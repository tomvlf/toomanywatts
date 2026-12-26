// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stands in for the model as long as no key is saved.
 */

import { err } from '$lib/shared-kernel/types';
import type { ToolGateway } from '../../domain/ports';

/** The production gateway while no AI provider is enabled: it reports why nothing was sent. */
export const gateway: ToolGateway = {
	/** No provider is configured. Report the blocking condition without a network request or fake reply. */
	async *stream() {
		if (globalThis.navigator?.onLine === false) yield err('Unavailable offline.');
		else yield err('No AI provider enabled. Nothing was sent.');
	}
};
