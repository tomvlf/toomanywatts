// SPDX-License-Identifier: Apache-2.0
/**
 * @file The devices context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 */

import type { ControlMode, Protocol } from '../../application/dto';

export const en = {
	/** The Devices panel of Settings. */
	devices: 'Devices',
	choose_type: 'Choose type',
	device_type: 'Device type',
	connect_type: 'Connect type',
	/** The name of each kind of device in the list. */
	protocols: {
		simulator: 'Simulator (no hardware)',
		ftms: 'Smart trainer or treadmill (FTMS)',
		'fec-ble': 'Tacx / FE-C over Bluetooth',
		'ant-fec': 'ANT+ USB dongle',
		hrs: 'Heart rate strap',
		cscs: 'Speed / cadence sensor',
		cps: 'Power meter',
		rscs: 'Running footpod (RSC)',
		obc: 'Controller (OpenBikeControl)'
	} satisfies Record<Protocol, string>,
	/** The name of each way of steering. */
	controls: {
		erg: 'ERG',
		resistance: 'Resistance',
		slope: 'Slope',
		speed: 'Speed',
		incline: 'Incline'
	} satisfies Record<ControlMode, string>,
	buttons_only: 'Buttons only',
	power: 'Power',
	cadence: 'Cadence',
	heart_rate: 'Heart rate',
	speed: 'Speed',
	disconnect: 'Disconnect',
	trainer_mode: 'Trainer mode',
	target: 'Target',
	apply: 'Apply',
	sent: (target: number, unit: string) => `Sent ${target} ${unit}.`,
	disconnected: 'Disconnected.',
	failed: 'Failed.',
	telemetry_only: 'Telemetry only',
	known: 'Known',
	forget: 'Forget',

	/** The one Connect button. */
	connect_device: 'Connect a device',
	waiting_picker: 'Waiting for the browser’s device list...',
	connected: (name: string) => `Connected ${name}.`,
	the_device: 'the device',

	/** The connection badge. */
	connecting: 'Connecting',
	connected_state: 'Connected',
	reconnecting: (attempt: number) => `Reconnecting (attempt ${attempt})`,
	disconnected_state: 'Disconnected',

	/** The words around the browser's permission question. */
	picker_kinds: {
		ftms: 'smart trainers and treadmills',
		'fec-ble': 'Tacx and FE-C trainers',
		hrs: 'heart rate straps',
		cscs: 'speed and cadence sensors',
		cps: 'power meters',
		rscs: 'running footpods',
		obc: 'controllers that speak OpenBikeControl over Bluetooth'
	} satisfies Partial<Record<Protocol, string>>,
	picker_any: 'Lists nearby Bluetooth devices. Readings stay on this device.',
	picker_any_no_bluetooth:
		'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS. The simulator and riding without sensors still work.',
	picker_simulator:
		'No hardware and no browser prompt: the simulator makes test readings, saved as simulated.',
	picker_no_bluetooth:
		'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS to connect a trainer or sensor. The simulator and riding without sensors still work here.',
	picker_bluetooth: (kind: string) =>
		`Connect opens your browser's Bluetooth list of nearby ${kind}. Nothing connects unless you pick it, and readings stay on this device.`,
	picker_generic:
		'Connect opens your browser’s device list. Nothing connects unless you pick it, and readings stay on this device.',
	refusal_cancelled:
		'No device was chosen. Choose Connect to try again, or ride with the simulator or without sensors: missing readings show as --.',
	refusal_blocked:
		'The browser blocked device access. Allow Bluetooth for this site in the browser’s site settings, then try again. Riding without sensors still works.',
	refusal_unavailable:
		'This browser cannot reach Bluetooth devices. Use Chrome, Edge, Opera, Brave or Samsung Internet on Android or desktop. The simulator and riding without sensors still work here.'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
