// SPDX-License-Identifier: Apache-2.0
/**
 * @file The device information that other parts of the app may use.
 */

import type { ConnectionStatus } from '../domain/services/connection-board';
export type {
	ControllerPress,
	ControlMode,
	DeviceCapabilities,
	DeviceInfo,
	DeviceKind,
	HapticPattern,
	Protocol,
	SavedDevice,
	SensorSample
} from '../domain/model';
export { retiredProtocolNotice } from '../domain/model';
/** Public status snapshot; consumers can observe a link without access to its gateway or teardown. */
export type ConnectionDto = ConnectionStatus;
