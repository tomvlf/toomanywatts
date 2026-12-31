// SPDX-License-Identifier: Apache-2.0
/**
 * @file The devices context's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const nl: Messages = {
	devices: 'Apparaten',
	choose_type: 'Kies type',
	device_type: 'Apparaattype',
	connect_type: 'Verbind type',
	protocols: {
		simulator: 'Simulator (geen hardware)',
		ftms: 'Slimme trainer of loopband (FTMS)',
		'fec-ble': 'Tacx / FE-C via Bluetooth',
		'ant-fec': 'ANT+ USB-dongle',
		hrs: 'Hartriem',
		cscs: 'Snelheid- / cadanssensor',
		cps: 'Vermogensmeter',
		rscs: 'Loop-footpod (RSC)',
		obc: 'Controller (OpenBikeControl)'
	},
	controls: {
		erg: 'ERG',
		resistance: 'Weerstand',
		slope: 'Helling',
		speed: 'Snelheid',
		incline: 'Stijging'
	},
	buttons_only: 'Alleen knoppen',
	power: 'Vermogen',
	cadence: 'Cadans',
	heart_rate: 'Hartfrequentie',
	speed: 'Snelheid',
	disconnect: 'Verbreken',
	trainer_mode: 'Trainermodus',
	target: 'Doel',
	apply: 'Toepassen',
	sent: (target, unit) => `${target} ${unit} verzonden.`,
	disconnected: 'Verbroken.',
	failed: 'Mislukt.',
	telemetry_only: 'Alleen telemetrie',
	known: 'Bekend',
	forget: 'Vergeten',

	connect_device: 'Apparaat verbinden',
	waiting_picker: 'Wachten op de apparatenlijst van de browser...',
	connected: (name) => `Verbonden met ${name}.`,
	the_device: 'het apparaat',

	connecting: 'Verbinden',
	connected_state: 'Verbonden',
	reconnecting: (attempt) => `Opnieuw verbinden (poging ${attempt})`,
	disconnected_state: 'Verbroken',

	picker_kinds: {
		ftms: 'slimme trainers en loopbanden',
		'fec-ble': 'Tacx- en FE-C-trainers',
		hrs: 'hartriemen',
		cscs: 'snelheid- en cadanssensoren',
		cps: 'vermogensmeters',
		rscs: 'loop-footpods',
		obc: 'controllers die OpenBikeControl via Bluetooth spreken'
	},
	picker_any: 'Toont Bluetooth-apparaten in de buurt. Metingen blijven op dit apparaat.',
	picker_any_no_bluetooth:
		'Deze browser kan geen Bluetooth-apparaten bereiken. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet via HTTPS. De simulator en rijden zonder sensoren werken nog steeds.',
	picker_simulator:
		'Geen hardware en geen browservraag: de simulator maakt testmetingen, opgeslagen als gesimuleerd.',
	picker_no_bluetooth:
		'Deze browser kan geen Bluetooth-apparaten bereiken. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet via HTTPS om een trainer of sensor te verbinden. De simulator en rijden zonder sensoren werken hier nog steeds.',
	picker_bluetooth: (kind) =>
		`Verbinden opent de Bluetooth-lijst van je browser met ${kind} in de buurt. Er wordt niets verbonden tenzij je het kiest, en metingen blijven op dit apparaat.`,
	picker_generic:
		'Verbinden opent de apparatenlijst van je browser. Er wordt niets verbonden tenzij je het kiest, en metingen blijven op dit apparaat.',
	refusal_cancelled:
		'Geen apparaat gekozen. Kies Verbinden om opnieuw te proberen, of rijd met de simulator of zonder sensoren: ontbrekende metingen tonen --.',
	refusal_blocked:
		'De browser blokkeerde apparaattoegang. Sta Bluetooth toe voor deze site in de site-instellingen van de browser en probeer opnieuw. Rijden zonder sensoren werkt nog steeds.',
	refusal_unavailable:
		'Deze browser kan geen Bluetooth-apparaten bereiken. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet op Android of desktop. De simulator en rijden zonder sensoren werken hier nog steeds.'
};
