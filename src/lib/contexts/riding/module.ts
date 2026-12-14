// SPDX-License-Identifier: Apache-2.0
import { SaveSession } from './application/use-cases/SaveSession';
import { ChooseCountdownBeep } from './application/use-cases/ChooseCountdownBeep';
import { readCountdownBeep } from './application/queries/countdown-beep';
import { localCountdownBeepStore } from './infrastructure/repositories/countdown-beep.local';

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
