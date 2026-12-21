// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import type { AiKeyStore, AiModelCatalog, Clock, RideInProgress } from './domain/ports';
import {
	ChooseAiModel,
	ConnectAiProvider,
	DisconnectAiProvider
} from './application/use-cases/ConnectAiProvider';
import { readAiConnection } from './application/queries/connection';

export { register } from './infrastructure/module';

/** What the AI advisor needs from composition. */
export type AiChatDeps = Readonly<{
	store: AiKeyStore;
	catalog: AiModelCatalog;
	clock: Clock;
	riding: RideInProgress;
	bus: EventBus;
}>;

/** Compose the AI advisor operations pages call; adapters stay behind the ports. */
export function aiChat(deps: AiChatDeps) {
	return {
		connect: ConnectAiProvider(deps),
		disconnect: DisconnectAiProvider(deps),
		chooseModel: ChooseAiModel(deps),
		connection: readAiConnection(deps.store)
	};
}

/** The AI advisor operations composition exposes to the UI. */
export type AiChatApp = ReturnType<typeof aiChat>;
