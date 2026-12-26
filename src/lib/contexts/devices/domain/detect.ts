// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out what kind of device was picked. A Bluetooth device lists the "services" it offers, and
 * each kind of device has its own.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { DeviceKind, Protocol } from './model';

/** One protocol the app can connect, with the GATT service UUIDs that reveal it. */
export type DetectionCandidate = Readonly<{
	/** The language the device speaks. */
	protocol: Protocol;
	/** What it is to the rider. */
	kind: DeviceKind;
	/** The services that give it away. */
	services: readonly string[];
}>;
/** The protocol `detectProtocol` chose for a picked device, and the kind it then is. */
export type Detection = Readonly<{ protocol: Protocol; kind: DeviceKind }>;

/**
 * Most capable first: a trainer controls and measures, so it wins over the power, speed/cadence,
 * heart-rate and footpod services it may also expose, and the device is connected once.
 */
const ORDER: readonly Protocol[] = ['ftms', 'fec-ble', 'cps', 'cscs', 'hrs', 'rscs', 'obc'];

/**
 * Choose the one protocol to connect a picked device with, from the primary services it exposes.
 * UUIDs compare case-insensitively; a device with no supported service is reported, not guessed.
 */
export function detectProtocol(
	services: readonly string[],
	candidates: readonly DetectionCandidate[]
): Result<Detection> {
	const offered = new Set(services.map((service) => service.toLowerCase()));
	const ranked = [...candidates]
		.filter((candidate) => ORDER.includes(candidate.protocol))
		.sort((a, b) => ORDER.indexOf(a.protocol) - ORDER.indexOf(b.protocol));
	const match = ranked.find((candidate) =>
		candidate.services.some((service) => offered.has(service.toLowerCase()))
	);
	return match
		? ok({ protocol: match.protocol, kind: match.kind })
		: err(
				'This device offers no service Too Many Watts can use (trainer, power meter, speed or cadence sensor, heart rate strap, footpod or OpenBikeControl controller).'
			);
}
