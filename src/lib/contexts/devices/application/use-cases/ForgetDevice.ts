import type { ID } from '$lib/shared-kernel/types';
import type { DeviceRegistry } from '../../domain/ports';
export const ForgetDevice =
	({ registry }: { registry: DeviceRegistry }) =>
	(id: ID) =>
		registry.forget(id);
