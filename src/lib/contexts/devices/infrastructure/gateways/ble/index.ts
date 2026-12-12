// SPDX-License-Identifier: Apache-2.0
import type { DeviceGateway } from '../../../domain/ports';
import { FtmsGateway } from './ftms';
import {
	CadenceSpeedGateway,
	CyclingPowerGateway,
	HeartRateGateway,
	FootpodGateway
} from './gatt-sensors';
import { WahooWcpsGateway } from './wcps';
import { FecBleGateway } from './fec';
import type { BleDeps } from './ble-gateway';

/** Every Web Bluetooth gateway, in picker order. Each is inert until the user opens its picker. */
export const bluetoothGateways = (deps: BleDeps): DeviceGateway[] => [
	FtmsGateway(deps),
	WahooWcpsGateway(deps),
	FecBleGateway(deps),
	HeartRateGateway(deps),
	CadenceSpeedGateway(deps),
	CyclingPowerGateway(deps),
	FootpodGateway(deps)
];
