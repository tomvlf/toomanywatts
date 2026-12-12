// SPDX-License-Identifier: Apache-2.0
import { SaveSession } from './application/use-cases/SaveSession';

type SaveSessionRegistrar = Readonly<{
	/** Keep the registration dependency narrower than the container that supplies storage. */
	bindSaveSession(factory: typeof SaveSession): void;
}>;

/** Offer the save factory to composition; persistence supplies its repository independently. */
export function register(container: SaveSessionRegistrar): void {
	container.bindSaveSession(SaveSession);
}
