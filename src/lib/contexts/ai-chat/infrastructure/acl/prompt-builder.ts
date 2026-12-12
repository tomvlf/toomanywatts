// SPDX-License-Identifier: Apache-2.0
import type { Message } from '../../domain/model';
/**
 * Serialize a caller-selected exchange and at most one reference. This adapter does not
 * fetch the referenced training data or decide what the user has consented to send.
 */
export function buildPrompt(
	selected: readonly Message[],
	attachment?: { kind: 'workout' | 'activity' | 'plan'; id: string }
) {
	return JSON.stringify({ selected, attachment });
}
