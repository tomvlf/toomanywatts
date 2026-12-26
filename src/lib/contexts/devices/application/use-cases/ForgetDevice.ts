// SPDX-License-Identifier: Apache-2.0
/**
 * @file Takes a device off the list of known devices.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { DeviceRegistry } from '../../domain/ports';
/** Remove a known-device entry locally; this neither closes a link nor revokes browser permission. */
export const ForgetDevice =
	/** Needs only the list of remembered devices. */
	({ registry }: { registry: DeviceRegistry }) =>
		(id: ID) =>
			registry.forget(id);
