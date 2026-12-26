// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets the rider pick a device of one type from the browser's list.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { DeviceInfo, Protocol } from '../../domain/model';
import type { GatewayLookup, ScanFilter } from '../../domain/ports';

// Bound collection even for gateways that yield more than the browser's single selection.
const MAX_RESULTS = 20;
/** Opens the browser picker for one protocol; cancelling is reported, not treated as success. */
export const ScanDevices =
	/** Needs only the code that speaks to devices. */
	({ gateways }: { gateways: GatewayLookup }) =>
		async (protocol: Protocol, filter?: ScanFilter): Promise<Result<DeviceInfo[]>> => {
			const gateway = gateways(protocol);
			if (!gateway) return err(`${protocol} is not available in this browser.`);
			const found: DeviceInfo[] = [];
			try {
				for await (const device of gateway.scan(filter)) {
					found.push(device);
					if (found.length >= MAX_RESULTS) break;
				}
			} catch (reason) {
				return err(message(reason));
			}
			return found.length ? ok(found) : err('No device was selected.');
		};
/** Preserve a picker exception's name when the browser supplies no human-readable message. */
const message = (reason: unknown) =>
	reason instanceof Error ? reason.message || reason.name : String(reason);
