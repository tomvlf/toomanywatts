// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { DeviceRegistry } from '../../domain/ports';
/** Remove a known-device entry locally; this neither closes a link nor revokes browser permission. */
export const ForgetDevice =
	({ registry }: { registry: DeviceRegistry }) =>
	(id: ID) =>
		registry.forget(id);
