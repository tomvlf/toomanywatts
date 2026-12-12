import type { DeviceClock, DeviceGateway } from '../../../domain/ports';
import { FtmsGateway } from './ftms';
import { CadenceSpeedGateway, CyclingPowerGateway, HeartRateGateway } from './gatt-sensors';
import { WahooWcpsGateway } from './wcps';
import { FecBleGateway } from './fec';
import type { BleApi } from './web-bluetooth';

/** Every Web Bluetooth gateway, in picker order. Each is inert until the user opens its picker. */
export const bluetoothGateways = (deps: {
	clock: DeviceClock;
	bluetooth?: () => BleApi | undefined;
}): DeviceGateway[] => [
	FtmsGateway(deps),
	WahooWcpsGateway(deps),
	FecBleGateway(deps),
	HeartRateGateway(deps),
	CadenceSpeedGateway(deps),
	CyclingPowerGateway(deps)
];
