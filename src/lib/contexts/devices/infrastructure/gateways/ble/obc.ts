// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects handlebar controllers with buttons, to shift or skip a step without touching the screen.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { capabilities } from '../../../domain/model';
import { pressEdges } from '../../../domain/services/press-edges';
import { OBC, OBC_BUTTON, decodeButtons, encodeAppInfo, encodeHaptic } from '../../acl/obc';
import { bleGateway, failure, type BleDeps, type BleProfile } from './ble-gateway';
import { notify, write, type BleCharacteristic } from './web-bluetooth';

/** Who listens, as App Info tells the controller; the version is the app generation. */
export const OBC_APP = { id: 'toomanywatts', version: '2' } as const;

/**
 * OpenBikeControl controller over Bluetooth: buttons only, no readings and no trainer control.
 * After connecting it says which buttons TMW handles (App Info), then publishes the press edge
 * of each. A controller without App Info or haptics still works; a reconnect restores nothing
 * but the button subscription.
 */
export const obcProfile: BleProfile = {
	protocol: 'obc',
	kind: 'controller',
	services: [OBC.service],
	capabilities: capabilities({}, {}),
	/** Say which buttons the app uses, then listen for presses. */
	async open(server, _emit, _clock, notice, press) {
		const service = await server.getPrimaryService(OBC.service);
		const buttons = await service.getCharacteristic(OBC.buttonState);
		// App Info is optional for a controller: without it every button is still sent.
		const info = encodeAppInfo(OBC_APP.id, OBC_APP.version, Object.values(OBC_BUTTON));
		if (info.ok) {
			const sent = await service
				.getCharacteristic(OBC.appInfo)
				.then((characteristic) => write(characteristic, info.value))
				.then(
					() => null,
					(reason: unknown) => failure(reason)
				);
			notice(sent === null ? null : `The controller did not take the button list: ${sent}`);
		}
		const haptics: BleCharacteristic | null = await service
			.getCharacteristic(OBC.haptic)
			.catch(() => null);
		const edges = pressEdges();
		const stop = await notify(buttons, (bytes) => {
			const changes = decodeButtons(bytes);
			// A malformed message is dropped; it must never become a press.
			if (!changes.ok) return;
			for (const value of edges(changes.value)) press(value);
		});
		return ok({
			capabilities: this.capabilities,
			control: {},
			...(haptics && {
				/** Make the controller vibrate. */
				async haptic(pattern): Promise<Result<void>> {
					try {
						await write(haptics, encodeHaptic(pattern));
						return ok(undefined);
					} catch (reason) {
						return err(`The controller did not vibrate: ${failure(reason)}`);
					}
				}
			}),
			close: stop
		});
	}
};

/** Register an OpenBikeControl controller in the device picker. */
export const ObcGateway = (deps: BleDeps) => bleGateway(obcProfile, deps);
