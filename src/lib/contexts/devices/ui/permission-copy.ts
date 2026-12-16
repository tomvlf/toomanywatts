// SPDX-License-Identifier: Apache-2.0
import type { Protocol } from '../application/dto';

/**
 * Plain words before and after the browser's device picker (DESIGN.md rule 5): why the picker
 * opens and what stays local, and after a refusal how to retry and what still works.
 */
const bluetooth: Partial<Record<Protocol, string>> = {
	ftms: 'smart trainers and treadmills',
	'fec-ble': 'Tacx and FE-C trainers',
	hrs: 'heart rate straps',
	cscs: 'speed and cadence sensors',
	cps: 'power meters',
	rscs: 'running footpods'
};

/**
 * One sentence shown next to Connect a device, before the picker for every kind opens. A pace
 * sport names only what a runner uses, so a run screen never talks about power.
 */
export const anyPickerReason = (pace = false, bluetoothAvailable = true) => {
	if (!bluetoothAvailable)
		return 'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS to connect a trainer or sensor. The simulator and riding without sensors still work here.';
	return `Connect a device opens your browser’s Bluetooth list of nearby ${
		pace
			? 'treadmills, footpods and heart rate straps'
			: 'trainers, treadmills, power meters, speed and cadence sensors, heart rate straps and footpods'
	}. The app recognises the type itself. Nothing connects unless you pick it, and readings stay on this device.`;
};

/** One sentence shown next to Connect for the chosen device type. */
export function pickerReason(protocol: Protocol, bluetoothAvailable = true): string {
	if (protocol === 'simulator')
		return 'No hardware and no browser prompt: the simulator makes test readings, saved as simulated.';
	if (!bluetoothAvailable)
		return 'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS to connect a trainer or sensor. The simulator and riding without sensors still work here.';
	const kind = bluetooth[protocol];
	if (kind)
		return `Connect opens your browser's Bluetooth list of nearby ${kind}. Nothing connects unless you pick it, and readings stay on this device.`;
	return 'Connect opens your browser’s device list. Nothing connects unless you pick it, and readings stay on this device.';
}

/**
 * The next step after a failed scan, or null when the error already says it. A cancelled
 * picker and a blocked permission both leave the app usable without sensors.
 */
export function afterRefusal(error: string): string | null {
	if (/cancel|No device was selected|NotFoundError/i.test(error))
		return 'No device was chosen. Choose Connect to try again, or ride with the simulator or without sensors: missing readings show as --.';
	if (/NotAllowedError|SecurityError|permission|denied|blocked/i.test(error))
		return 'The browser blocked device access. Allow Bluetooth for this site in the browser’s site settings, then try again. Riding without sensors still works.';
	if (/unavailable|not available/i.test(error))
		return 'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet on Android or desktop. The simulator and riding without sensors still work here.';
	return null;
}
