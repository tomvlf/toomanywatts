// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
/** PWA setup needs the mounted layout and its update callback, not a container-time subscription. */
export function register(_container: Container): void {
	/* No bindings yet. */
}
