// SPDX-License-Identifier: Apache-2.0
/**
 * @file The list of all Bluetooth devices the app can use.
 */

import { FtmsGateway } from './ftms';
import {
	CadenceSpeedGateway,
	CyclingPowerGateway,
	HeartRateGateway,
	FootpodGateway
} from './gatt-sensors';
import { FecBleGateway } from './fec';
import { ObcGateway } from './obc';
import type { BleDeps, BleGateway } from './ble-gateway';
import { bleDetector } from './detector';

/** Every Web Bluetooth gateway, in picker order. Each is inert until the user opens its picker. */
export const bluetoothGateways = (deps: BleDeps): BleGateway[] => [
	FtmsGateway(deps),
	FecBleGateway(deps),
	HeartRateGateway(deps),
	CadenceSpeedGateway(deps),
	CyclingPowerGateway(deps),
	FootpodGateway(deps),
	ObcGateway(deps)
];

/** The Bluetooth gateways and one detector that picks any supported device and hands it to them. */
export function bluetoothDevices(deps: BleDeps) {
	const gateways = bluetoothGateways(deps);
	return { gateways, detector: bleDetector(gateways, deps) };
}
