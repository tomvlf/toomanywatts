// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the app that this part exists.
 */

import type { Container } from '$lib/composition';
/** Discovery hook only. Composition binds the one-shot location check and the cockpit owns watches. */
export function register(_container: Container): void {
	/* No bindings yet. */
}
