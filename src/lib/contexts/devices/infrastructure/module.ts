// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the app that this part exists. The rest loads only when a device is needed.
 */

import type { Container } from '$lib/composition';
/** Satisfy composition discovery without opening a transport or constructing a devices session. */
export function register(_container: Container): void {
	/* Device use cases are wired lazily by devices() in ../module.ts. */
}
