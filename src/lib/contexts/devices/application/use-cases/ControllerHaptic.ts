// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes a handlebar controller vibrate as an answer to a press.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { HapticPattern } from '../../domain/model';
import type { DeviceDeps } from '../deps';

/**
 * Ask the connected controller to vibrate, for example once for an accepted shift. Without a
 * connected controller, or one without haptics, it says so; the ride never depends on it.
 */
export const ControllerHaptic =
	({ gateways, board }: Pick<DeviceDeps, 'gateways' | 'board'>) =>
	async (pattern: HapticPattern): Promise<Result<void>> => {
		const gateway = gateways('obc');
		if (!gateway?.haptic || board.get('obc')?.state !== 'connected')
			return err('No controller is connected.');
		return gateway.haptic(pattern);
	};
