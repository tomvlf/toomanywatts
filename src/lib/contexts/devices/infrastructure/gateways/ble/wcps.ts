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
		const leaveSim = (send: () => Promise<Result<void>>) => async () => {
			const result = await send();
			if (result.ok) simulating = false;
			return result;
		};
		return ok({
			capabilities: this.capabilities,
			control: {
				erg: (watts) => leaveSim(() => channel.send(encodeErg(watts)))(),
				resistance: (percent) => leaveSim(() => channel.send(encodeResistance(percent)))(),
				slope: async (grade) => {
					if (!simulating) {
						const sim = await channel.send(encodeSimMode(SIM_DEFAULTS));
						if (!sim.ok) return sim;
						simulating = true;
					}
					return channel.send(encodeGrade(grade));
				}
			},
			close: () => stops.forEach((stop) => stop())
		});
	}
};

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
