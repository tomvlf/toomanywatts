// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
/** Tells the app that this part exists. The rest loads only when it is needed. */
export function register(_container: Container): void {
	// Composition binds the Intervals.icu use cases through `integrations/module.ts`.
}
