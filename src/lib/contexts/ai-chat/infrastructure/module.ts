// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
/** Tells the app that this part exists. */
export function register(_container: Container): void {
	// Composition binds the read-only send operation directly. Chat needs no repository bindings.
}
