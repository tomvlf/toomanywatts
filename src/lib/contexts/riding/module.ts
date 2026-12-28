// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the ride part together for the rest of the app.
 */

import { SaveSession } from './application/use-cases/SaveSession';
import { ChooseCountdownBeep } from './application/use-cases/ChooseCountdownBeep';
import { ChooseKeepScreenOn } from './application/use-cases/ChooseKeepScreenOn';
import { readCountdownBeep } from './application/queries/countdown-beep';
import { readKeepScreenOn } from './application/queries/keep-screen-on';
import { ChooseBikeWeight } from './application/use-cases/ChooseBikeWeight';
import { readBikeWeight } from './application/queries/bike-weight';
import { localBikeWeightStore } from './infrastructure/repositories/bike-weight.local';
import {
	localCountdownBeepStore,
	localKeepScreenOnStore
} from './infrastructure/repositories/cockpit-choices.local';
import { browserScreenWake } from './infrastructure/gateways/screen-wake';

/** The place where the app keeps its ways to save. */
type SaveSessionRegistrar = Readonly<{
	/** Keep the registration dependency narrower than the container that supplies storage. */
	bindSaveSession(factory: typeof SaveSession): void;
}>;

/** Offer the save factory to composition; persistence supplies its repository independently. */
export function register(container: SaveSessionRegistrar): void {
	container.bindSaveSession(SaveSession);
}

/** The cockpit's remembered countdown beep choice; off until chosen, failures reported. */
export const countdownBeep = () => readCountdownBeep(localCountdownBeepStore());
/** Remember the start form's beep checkbox for the next ride on this device. */
export const chooseCountdownBeep = () => ChooseCountdownBeep(localCountdownBeepStore());
/** The remembered "keep the screen on" choice; off until chosen, failures reported. */
export const keepScreenOn = () => readKeepScreenOn(localKeepScreenOnStore());
/** Remember the start form's screen checkbox for the next ride on this device. */
export const chooseKeepScreenOn = () => ChooseKeepScreenOn(localKeepScreenOnStore());
/** The bike weight in kg for shifting and the simulator; 9 kg until set, failures reported. */
export const bikeWeight = () => readBikeWeight(localBikeWeightStore());
/** Remember the Settings bike weight on this device after checking it is 3 to 30 kg. */
export const chooseBikeWeight = () => ChooseBikeWeight(localBikeWeightStore());
/** The browser's screen wake lock, taken only for a ride the rider opted in for. */
export const screenWake = () => browserScreenWake();
/** The native shell's wake lock; the player page picks one gateway per platform. */
export { nativeScreenWake } from './infrastructure/gateways/screen-wake-native';
