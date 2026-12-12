// SPDX-License-Identifier: Apache-2.0
import { ok, err, type Result } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import type { DeviceClock } from '../../../domain/ports';
import { decodeCyclingPower, kmh, revolutionRate, rpm } from '../../acl/gatt-sensors';
import {
	SIM_DEFAULTS,
	WCPS,
	WHEEL_MM,
	decodeReply,
	encodeErg,
	encodeGrade,
	encodeResistance,
	encodeSimMode,
	encodeUnlock,
	encodeWheelCircumference
} from '../../acl/wcps';
import { bleGateway, type BleProfile } from './ble-gateway';
import { commandChannel } from './command-channel';
import { notify, uuid, type BleApi } from './web-bluetooth';

export const wcpsProfile: BleProfile = {
	protocol: 'wcps',
	kind: 'trainer',
	services: [uuid(WCPS.service)],
	namePrefixes: ['KICKR', 'Wahoo'],
	capabilities: capabilities(
		{ erg: true, resistance: true, slope: true },
		{ power: true, cadence: true, speed: true }
	),
	/** Unlock the KICKR and establish simulation parameters before subscribing to power telemetry. */
	async open(server, emit, clock) {
		const service = await server.getPrimaryService(uuid(WCPS.service));
		const point = await service.getCharacteristic(WCPS.control);
		const channel = commandChannel(point, clock, decodeReply);
		const stops = [await notify(point, channel.receive)];
		const init = await sequence([
			() => channel.send(encodeUnlock()),
			() => channel.send(encodeSimMode(SIM_DEFAULTS)),
			() => channel.send(encodeWheelCircumference(WHEEL_MM))
		]);
		if (!init.ok) {
			stops.forEach((stop) => stop());
			return err(`The KICKR did not unlock: ${init.error}`);
		}
		// CPS wheel and crank events use different tick rates and counter widths, reset per link.
		const crank = revolutionRate({ revBits: 16, ticksPerSecond: 1024 });
		const wheel = revolutionRate({ revBits: 32, ticksPerSecond: 2048 });
		stops.push(
			await notify(await service.getCharacteristic(uuid(WCPS.measurement)), (bytes) => {
				const measurement = decodeCyclingPower(bytes);
				if (!measurement.ok) return;
				const { power, crank: c, wheel: w } = measurement.value;
				emit({
					power,
					...(c && { cadence: rpm(crank(c, clock.now())) }),
					...(w && { speed: kmh(wheel(w, clock.now())) })
				});
			})
		);
		// ERG and resistance leave SIM mode; KICKRs may reject a grade until SIM is restored.
		let simulating = true;
		/** Mark SIM inactive only after the device acknowledges a change of mode. */
		const leaveSim = (send: () => Promise<Result<void>>) => async () => {
			const result = await send();
			if (result.ok) simulating = false;
			return result;
		};
		return ok({
			capabilities: this.capabilities,
			control: {
				/** Request constant watts and track the mode change for the next grade command. */
				erg: (watts) => leaveSim(() => channel.send(encodeErg(watts)))(),
				/** Send fixed resistance on the inverted WCPS scale, leaving SIM on success. */
				resistance: (percent) => leaveSim(() => channel.send(encodeResistance(percent)))(),
				/** Restore SIM when needed; never send a grade after a failed mode transition. */
				slope: async (grade) => {
					if (!simulating) {
						const sim = await channel.send(encodeSimMode(SIM_DEFAULTS));
						if (!sim.ok) return sim;
						simulating = true;
					}
					return channel.send(encodeGrade(grade));
				}
			},
			/** Detach both control-point and cycling-power listeners from this GATT session. */
			close: () => stops.forEach((stop) => stop())
		});
	}
};

/** Run dependent initialization commands in order, stopping at the first unconfirmed step. */
async function sequence(steps: (() => Promise<Result<void>>)[]): Promise<Result<void>> {
	for (const step of steps) {
		const result = await step();
		if (!result.ok) return result;
	}
	return ok(undefined);
}

/** Wahoo KICKR trainers over the proprietary WCPS control point. */
export const WahooWcpsGateway = (deps: {
	clock: DeviceClock;
	bluetooth?: () => BleApi | undefined;
}) => bleGateway(wcpsProfile, deps);
