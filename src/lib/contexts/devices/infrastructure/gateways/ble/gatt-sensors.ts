import { ok } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import {
	GATT,
	decodeCsc,
	decodeCyclingPower,
	decodeHeartRate,
	decodeRsc,
	kmh,
	revolutionRate,
	rpm,
	type CscMeasurement
} from '../../acl/gatt-sensors';
import { bleGateway, type BleDeps, type BleProfile, type Readings } from './ble-gateway';
import { notify, uuid, type BleServer } from './web-bluetooth';

const subscribe = async (
	server: BleServer,
	{ service, measurement }: { service: number; measurement: number },
	listener: (bytes: Uint8Array) => void
) =>
	notify(
		await (await server.getPrimaryService(uuid(service))).getCharacteristic(uuid(measurement)),
		listener
	);

/** Converts counters to cadence/speed; a packet without the counter leaves that reading null. */
function rates(clock: DeviceClock, wheelTicks: number) {
	const wheel = revolutionRate({ revBits: 32, ticksPerSecond: wheelTicks });
	const crank = revolutionRate({ revBits: 16, ticksPerSecond: 1024 });
	return (measurement: CscMeasurement): Readings => ({
		...(measurement.wheel && { speed: kmh(wheel(measurement.wheel, clock.now())) }),
		...(measurement.crank && { cadence: rpm(crank(measurement.crank, clock.now())) })
	});
}

export const heartRateProfile: BleProfile = {
	protocol: 'hrs',
	kind: 'hr',
	services: [uuid(GATT.heartRate.service)],
	capabilities: capabilities({}, { hr: true }),
	async open(server, emit) {
		const stop = await subscribe(server, GATT.heartRate, (bytes) => {
			const hr = decodeHeartRate(bytes);
			if (hr.ok) emit({ hr: hr.value });
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

export const cadenceSpeedProfile: BleProfile = {
	protocol: 'cscs',
	kind: 'csc',
	services: [uuid(GATT.cadenceSpeed.service)],
	capabilities: capabilities({}, { cadence: true, speed: true }),
	async open(server, emit, clock) {
		const next = rates(clock, 1024);
		const stop = await subscribe(server, GATT.cadenceSpeed, (bytes) => {
			const measurement = decodeCsc(bytes);
			if (measurement.ok) emit(next(measurement.value));
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

export const cyclingPowerProfile: BleProfile = {
	protocol: 'cps',
	kind: 'cps',
	services: [uuid(GATT.cyclingPower.service)],
	capabilities: capabilities({}, { power: true, cadence: true, speed: true }),
	async open(server, emit, clock) {
		const next = rates(clock, 2048);
		const stop = await subscribe(server, GATT.cyclingPower, (bytes) => {
			const measurement = decodeCyclingPower(bytes);
			if (measurement.ok) emit({ power: measurement.value.power, ...next(measurement.value) });
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

export const footpodProfile: BleProfile = {
	protocol: 'rscs',
	kind: 'footpod',
	services: [uuid(GATT.runningSpeedCadence.service)],
	capabilities: capabilities({}, { cadence: true, speed: true }),
	async open(server, emit) {
		const stop = await subscribe(server, GATT.runningSpeedCadence, (bytes) => {
			const measurement = decodeRsc(bytes);
			if (measurement.ok) emit(measurement.value);
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

export const HeartRateGateway = (deps: BleDeps) => bleGateway(heartRateProfile, deps);
export const CadenceSpeedGateway = (deps: BleDeps) => bleGateway(cadenceSpeedProfile, deps);
export const CyclingPowerGateway = (deps: BleDeps) => bleGateway(cyclingPowerProfile, deps);
export const FootpodGateway = (deps: BleDeps) => bleGateway(footpodProfile, deps);
