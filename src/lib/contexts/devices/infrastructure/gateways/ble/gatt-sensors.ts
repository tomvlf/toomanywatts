// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects sensors that only measure: heart rate, speed, cadence, power and running.
 */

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

/** Discover a SIG measurement characteristic and return the session's notification disposer. */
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

/** Heart-rate straps (standard Heart Rate Service). */
export const heartRateProfile: BleProfile = {
	protocol: 'hrs',
	kind: 'hr',
	services: [uuid(GATT.heartRate.service)],
	capabilities: capabilities({}, { hr: true }),
	/** Stream valid strap readings in bpm; a malformed packet must not become a zero reading. */
	async open(server, emit) {
		const stop = await subscribe(server, GATT.heartRate, (bytes) => {
			const hr = decodeHeartRate(bytes);
			// A strap without skin contact sends 0: that is no reading, not a stopped heart.
			if (hr.ok) emit({ hr: hr.value || null });
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

/** Speed and cadence sensors (standard CSC service): rates come from counter deltas. */
export const cadenceSpeedProfile: BleProfile = {
	protocol: 'cscs',
	kind: 'csc',
	services: [uuid(GATT.cadenceSpeed.service)],
	capabilities: capabilities({}, { cadence: true, speed: true }),
	/** Start fresh CSC counter baselines on each link; both event clocks tick at 1024 Hz. */
	async open(server, emit, clock) {
		const next = rates(clock, 1024);
		const stop = await subscribe(server, GATT.cadenceSpeed, (bytes) => {
			const measurement = decodeCsc(bytes);
			if (measurement.ok) emit(next(measurement.value));
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

/** Power meters (standard Cycling Power Service): watts, plus cadence and speed when sent. */
export const cyclingPowerProfile: BleProfile = {
	protocol: 'cps',
	kind: 'cps',
	services: [uuid(GATT.cyclingPower.service)],
	capabilities: capabilities({}, { power: true, cadence: true, speed: true }),
	/** Emit watts immediately, adding optional rates using the CPS wheel clock of 2048 Hz. */
	async open(server, emit, clock) {
		const next = rates(clock, 2048);
		const stop = await subscribe(server, GATT.cyclingPower, (bytes) => {
			const measurement = decodeCyclingPower(bytes);
			if (measurement.ok) emit({ power: measurement.value.power, ...next(measurement.value) });
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

/** Running footpods (standard Running Speed and Cadence service): speed and steps per minute. */
export const footpodProfile: BleProfile = {
	protocol: 'rscs',
	kind: 'footpod',
	services: [uuid(GATT.runningSpeedCadence.service)],
	capabilities: capabilities({}, { cadence: true, speed: true }),
	/** Forward footpod speed and steps/min directly; unlike cycling sensors RSC needs no deltas. */
	async open(server, emit) {
		const stop = await subscribe(server, GATT.runningSpeedCadence, (bytes) => {
			const measurement = decodeRsc(bytes);
			if (measurement.ok) emit(measurement.value);
		});
		return ok({ capabilities: this.capabilities, control: {}, close: stop });
	}
};

/** Register a telemetry-only Heart Rate Service link in the device picker. */
export const HeartRateGateway = (deps: BleDeps) => bleGateway(heartRateProfile, deps);
/** Build one CSC link supporting wheel-only, crank-only or combined sensors. */
export const CadenceSpeedGateway = (deps: BleDeps) => bleGateway(cadenceSpeedProfile, deps);
/** Expose a standard cycling power meter without assuming proprietary trainer control. */
export const CyclingPowerGateway = (deps: BleDeps) => bleGateway(cyclingPowerProfile, deps);
/** Use the running measurement profile, not the cycling cadence counter decoder. */
export const FootpodGateway = (deps: BleDeps) => bleGateway(footpodProfile, deps);
