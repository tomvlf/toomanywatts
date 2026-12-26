// SPDX-License-Identifier: Apache-2.0
/**
 * @file What happens after a tap on "Connect a device".
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { DeviceDetector } from '../../domain/ports';
import type { ConnectionDto } from '../dto';
import type { DeviceDeps } from '../deps';
import { ConnectDevice } from './ConnectDevice';

/** Shown when the browser has no Web Bluetooth, so automatic detection cannot run. */
export const NO_DETECTION =
	'Finding devices automatically needs Web Bluetooth. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS, or use Choose type.';

/**
 * One Connect button for every kind of device: the browser picker offers every supported device,
 * the detected protocol connects it, and the saved device remembers that protocol.
 */
export const ConnectAnyDevice =
	/** Needs the usual device parts, and a detector when the browser can find devices. */
	(deps: DeviceDeps & Readonly<{ detector?: DeviceDetector }>) =>
		async (): Promise<Result<ConnectionDto>> => {
			if (!deps.detector) return err(NO_DETECTION);
			const picked = await deps.detector.pick();
			if (!picked.ok) return picked;
			const result = await ConnectDevice(deps)(picked.value.protocol, picked.value.device.id);
			// A refused connect leaves the detector's adopted GATT link open: release it.
			if (!result.ok) deps.detector.release?.();
			return result;
		};
