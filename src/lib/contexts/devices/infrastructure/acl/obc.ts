// SPDX-License-Identifier: Apache-2.0
import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { HapticPattern } from '../../domain/model';
import { bytes } from './bytes';

/**
 * OpenBikeControl over BLE (MIT, github.com/OpenBikeControl/openbikecontrol-protocol): the
 * controller advertises the service, the app connects as central, subscribes to button state
 * and writes its app info and haptic requests. The mDNS transport cannot run in a browser.
 */
export const OBC = {
	service: 'd273f680-d548-419d-b9d1-fa0472345229',
	buttonState: 'd273f681-d548-419d-b9d1-fa0472345229',
	haptic: 'd273f682-d548-419d-b9d1-fa0472345229',
	appInfo: 'd273f683-d548-419d-b9d1-fa0472345229'
} as const;

/** The button IDs TMW acts on; every other ID is decoded and left for the consumer to ignore. */
export const OBC_BUTTON = {
	shiftUp: 0x01,
	shiftDown: 0x02,
	gearSet: 0x03,
	increaseDifficulty: 0x30,
	decreaseDifficulty: 0x31,
	skipInterval: 0x32,
	pause: 0x33,
	resume: 0x34,
	previousInterval: 0x36
} as const;

/** Marks a message about buttons. */
const BUTTON_STATE = 0x01;
/** Marks a request to vibrate. */
const HAPTIC = 0x03;
/** Marks the message that says who this app is. */
const APP_INFO = 0x04;
/** The version of that message. */
const APP_INFO_VERSION = 0x01;

/** 0 released, 1 pressed, 2-255 an analog position. */
export type ButtonChange = Readonly<{ id: number; state: number }>;

/** Button State notification: type 0x01, then ID and state pairs. Odd or empty bodies are refused. */
export function decodeButtons(data: Uint8Array): Result<ButtonChange[]> {
	if (data.byteLength < 3 || data[0] !== BUTTON_STATE)
		return err('Not an OpenBikeControl button message.');
	if ((data.byteLength - 1) % 2 !== 0) return err('Truncated OpenBikeControl button message.');
	const changes: ButtonChange[] = [];
	for (let at = 1; at < data.byteLength; at += 2)
		changes.push({ id: data[at]!, state: data[at + 1]! });
	return ok(changes);
}

export type { HapticPattern };
/** The kinds of vibration, in the order the standard numbers them. */
const PATTERNS: readonly HapticPattern[] = [
	'stop',
	'single',
	'double',
	'triple',
	'long',
	'success',
	'warning',
	'error'
];

/** Fit a number into one byte (0 to 255). */
const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

/** Haptic request: pattern, duration in 10 ms units (0 = the device default), intensity 0-255. */
export const encodeHaptic = (pattern: HapticPattern, durationMs = 0, intensity = 0x80) =>
	bytes(HAPTIC, PATTERNS.indexOf(pattern), byte(durationMs / 10), byte(intensity));

/** The byte of each letter; only plain letters and signs are allowed. */
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0) & 0x7f);

/**
 * App Info: who listens and which buttons it handles, so the controller can skip the rest.
 * An empty ID list means every button. Strings are ASCII and at most 255 characters.
 */
export function encodeAppInfo(
	appId: string,
	appVersion: string,
	buttonIds: readonly number[]
): Result<Uint8Array> {
	const id = ascii(appId);
	const version = ascii(appVersion);
	if (!id.length || id.length > 255 || version.length > 255 || buttonIds.length > 255)
		return err('OpenBikeControl app info is out of range.');
	return ok(
		bytes(
			APP_INFO,
			APP_INFO_VERSION,
			id.length,
			...id,
			version.length,
			...version,
			buttonIds.length,
			...buttonIds.map(byte)
		)
	);
}
