// SPDX-License-Identifier: Apache-2.0
/**
 * @file The Bluetooth API for the current platform: the native transport plugin on an
 * Android shell, Web Bluetooth on the web. Both expose the same interfaces, so the
 * devices context's gateways, detector and codecs are shared unchanged. Pages ask here,
 * so no route binds a context's infrastructure directly.
 */

import { isNative } from '../contexts/app-shell/module';
import { nativeBluetooth } from '../contexts/devices/infrastructure/gateways/ble/ble-native';
import { bleTransportPlugin } from '../contexts/devices/infrastructure/gateways/ble/ble-transport';
import {
	browserBluetooth,
	type BleApi
} from '../contexts/devices/infrastructure/gateways/ble/web-bluetooth';

const plugin = isNative() ? bleTransportPlugin() : undefined;
const native = plugin ? nativeBluetooth(plugin) : undefined;

/**
 * The Bluetooth resolver for this platform. The native resolver is created once, so
 * device identity stays stable across gateways; the web path is the existing default.
 */
export const bluetooth = (): BleApi | undefined => (native ? native() : browserBluetooth());
