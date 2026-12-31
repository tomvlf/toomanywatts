// SPDX-License-Identifier: Apache-2.0
/**
 * @file The devices context's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import type { Messages } from './en';

export const fr: Messages = {
	devices: 'Appareils',
	choose_type: 'Choisir le type',
	device_type: 'Type d’appareil',
	connect_type: 'Connecter ce type',
	protocols: {
		simulator: 'Simulateur (sans matériel)',
		ftms: 'Home trainer ou tapis (FTMS)',
		'fec-ble': 'Tacx / FE-C en Bluetooth',
		'ant-fec': 'Dongle USB ANT+',
		hrs: 'Ceinture cardiaque',
		cscs: 'Capteur vitesse / cadence',
		cps: 'Capteur de puissance',
		rscs: 'Footpod de course (RSC)',
		obc: 'Contrôleur (OpenBikeControl)'
	},
	controls: {
		erg: 'ERG',
		resistance: 'Résistance',
		slope: 'Pente',
		speed: 'Vitesse',
		incline: 'Inclinaison'
	},
	buttons_only: 'Boutons uniquement',
	power: 'Puissance',
	cadence: 'Cadence',
	heart_rate: 'Fréquence cardiaque',
	speed: 'Vitesse',
	disconnect: 'Déconnecter',
	trainer_mode: 'Mode home trainer',
	target: 'Cible',
	apply: 'Appliquer',
	sent: (target, unit) => `Envoyé : ${target} ${unit}.`,
	disconnected: 'Déconnecté.',
	failed: 'Échec.',
	telemetry_only: 'Télémétrie uniquement',
	known: 'Connus',
	forget: 'Oublier',

	connect_device: 'Connecter un appareil',
	waiting_picker: 'En attente de la liste des appareils du navigateur...',
	connected: (name) => `${name} connecté.`,
	the_device: 'l’appareil',

	connecting: 'Connexion',
	connected_state: 'Connecté',
	reconnecting: (attempt) => `Reconnexion (essai ${attempt})`,
	disconnected_state: 'Déconnecté',

	picker_kinds: {
		ftms: 'home trainers et tapis',
		'fec-ble': 'home trainers Tacx et FE-C',
		hrs: 'ceintures cardiaques',
		cscs: 'capteurs de vitesse et de cadence',
		cps: 'capteurs de puissance',
		rscs: 'footpods de course',
		obc: 'contrôleurs qui parlent OpenBikeControl en Bluetooth'
	},
	picker_any: 'Liste les appareils Bluetooth à proximité. Les mesures restent sur cet appareil.',
	picker_any_no_bluetooth:
		'Ce navigateur ne peut pas atteindre les appareils Bluetooth. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet en HTTPS. Le simulateur et les sorties sans capteurs fonctionnent toujours.',
	picker_simulator:
		'Aucun matériel et aucune question du navigateur : le simulateur produit des mesures de test, enregistrées comme simulées.',
	picker_no_bluetooth:
		'Ce navigateur ne peut pas atteindre les appareils Bluetooth. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet en HTTPS pour connecter un home trainer ou un capteur. Le simulateur et les sorties sans capteurs fonctionnent toujours ici.',
	picker_bluetooth: (kind) =>
		`Connecter ouvre la liste Bluetooth de votre navigateur des ${kind} à proximité. Rien ne se connecte sans que vous le choisissiez, et les mesures restent sur cet appareil.`,
	picker_generic:
		'Connecter ouvre la liste des appareils de votre navigateur. Rien ne se connecte sans que vous le choisissiez, et les mesures restent sur cet appareil.',
	refusal_cancelled:
		'Aucun appareil choisi. Choisissez Connecter pour réessayer, ou roulez avec le simulateur ou sans capteurs : les mesures manquantes s’affichent --.',
	refusal_blocked:
		'Le navigateur a bloqué l’accès aux appareils. Autorisez Bluetooth pour ce site dans les réglages du navigateur, puis réessayez. Rouler sans capteurs fonctionne toujours.',
	refusal_unavailable:
		'Ce navigateur ne peut pas atteindre les appareils Bluetooth. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet sur Android ou ordinateur. Le simulateur et les sorties sans capteurs fonctionnent toujours ici.'
};
