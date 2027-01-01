// SPDX-License-Identifier: Apache-2.0
/**
 * @file The cockpit's screen wake lock for the current platform: the native recorder
 * plugin on an Android shell, the browser's Screen Wake Lock on the web. Pages ask here,
 * so no route binds a context's infrastructure directly.
 */

import { isNative } from '../contexts/app-shell/module';
import { recorderPlugin } from '../contexts/devices/infrastructure/gateways/recorder-plugin';
import { nativeScreenWake } from '../contexts/riding/infrastructure/gateways/screen-wake-native';
import { screenWake as browserScreenWake } from '../contexts/riding/module';
import type { ScreenWakeGateway } from '../contexts/riding/domain/ports';
export type { ScreenWakeGateway, ScreenWakeHold } from '../contexts/riding/domain/ports';

/** The wake lock gateway for this platform, taken only for a ride the rider opted in for. */
export function screenWake(): ScreenWakeGateway {
	const plugin = isNative() ? recorderPlugin() : undefined;
	return plugin ? nativeScreenWake(plugin) : browserScreenWake();
}
