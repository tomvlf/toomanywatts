// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words around the browser's question for permission.
 */

import type { Protocol } from '../application/dto';
import { messages } from './messages';

/**
 * Plain words before and after the browser's device picker (DESIGN.md rule 5): why the picker
 * opens and what stays local, and after a refusal how to retry and what still works.
 */

/**
 * One short line next to Connect a device, before the picker opens. The picker itself names the
 * devices, so the line only says where they come from and that readings stay local.
 */
export const anyPickerReason = (bluetoothAvailable = true) => {
	const m = messages();
	return bluetoothAvailable ? m.picker_any : m.picker_any_no_bluetooth;
};

/**
 * True when the person closed the picker without choosing: their own choice, so the Connect
 * button needs no message and stays ready for another try. Matches the browser's own error
 * words, which stay English whatever the app speaks.
 */
export const pickerCancelled = (error: string) =>
	/cancel|No device was selected|NotFoundError/i.test(error);

/** One sentence shown next to Connect for the chosen device type. */
export function pickerReason(protocol: Protocol, bluetoothAvailable = true): string {
	const m = messages();
	if (protocol === 'simulator') return m.picker_simulator;
	if (!bluetoothAvailable) return m.picker_no_bluetooth;
	const kinds: Partial<Record<Protocol, string>> = m.picker_kinds;
	const kind = kinds[protocol];
	if (kind) return m.picker_bluetooth(kind);
	return m.picker_generic;
}

/**
 * The next step after a failed scan, or null when the error already says it. A cancelled
 * picker and a blocked permission both leave the app usable without sensors. Matches the
 * browser's own error words, which stay English whatever the app speaks.
 */
export function afterRefusal(error: string): string | null {
	const m = messages();
	if (/cancel|No device was selected|NotFoundError/i.test(error)) return m.refusal_cancelled;
	if (/NotAllowedError|SecurityError|permission|denied|blocked/i.test(error))
		return m.refusal_blocked;
	if (/unavailable|not available/i.test(error)) return m.refusal_unavailable;
	return null;
}
