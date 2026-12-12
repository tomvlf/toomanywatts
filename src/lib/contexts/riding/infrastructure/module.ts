// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
/** The cockpit owns its timer per activity, so there is no application-wide timer to register. */
export function register(_container: Container): void {
	/* No infrastructure bindings yet. */
}
