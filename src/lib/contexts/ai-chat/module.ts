// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the chat together for the rest of the app.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type {
	AttachmentDeps,
	AiCommandDeps,
	AiKeyStore,
	AiModelCatalog,
	Clock,
	InspectDeps,
	RideInProgress,
	ToolGateway
} from './domain/ports';
import {
	ChooseAiModel,
	ConnectAiProvider,
	DisconnectAiProvider
} from './application/use-cases/ConnectAiProvider';
import { ListAiModels } from './application/use-cases/ListAiModels';
import { AcceptProposal } from './application/use-cases/AcceptProposal';
import { AskAdvisor } from './application/use-cases/AskAdvisor';
import { advisorPrompt } from './application/prompt';
import { readAiConnection } from './application/queries/connection';
import {
	INSPECT_TOOL_SCHEMAS,
	inspectHandlers,
	readAttachment
} from './infrastructure/acl/advisor-tools';
import { WRITE_TOOL_SCHEMAS, writeHandlers } from './infrastructure/acl/write-tools';

export { register } from './infrastructure/module';

/** What the AI advisor needs from composition. */
export type AiChatDeps = Readonly<{
	/** Keeps the key in this browser. */
	store: AiKeyStore;
	/** Lists the models a key may use. */
	catalog: AiModelCatalog;
	/** The current time. */
	clock: Clock;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
	/** Announces what happened. */
	bus: EventBus;
}>;

/** Compose the AI advisor operations pages call; adapters stay behind the ports. */
export function aiChat(deps: AiChatDeps) {
	return {
		connect: ConnectAiProvider(deps),
		disconnect: DisconnectAiProvider(deps),
		chooseModel: ChooseAiModel(deps),
		connection: readAiConnection(deps.store),
		listModels: ListAiModels(deps)
	};
}

/** The AI advisor operations composition exposes to the settings UI. */
export type AiChatApp = ReturnType<typeof aiChat>;

/** What the tool-enabled advisor needs on top of the settings surface. */
export type AdvisorDeps = Readonly<{
	/** Sends the questions. */
	gateway: ToolGateway;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
	/** Reads what the model asks for. */
	inspect: InspectDeps;
	/** Reads the item the athlete attached. */
	attachment: AttachmentDeps;
	/** The plan commands bound from Coaching. */
	commands: AiCommandDeps;
	/** Today and its weekday, for the prompt. */
	today: () => Readonly<{ today: string; weekday: string }>;
	/** The saved connection's model, for the audit source; 'unknown' without one. */
	model: () => string;
}>;

/** Compose the advisor: tools run locally through bound handlers, and only `accept` saves. */
export function advisor(deps: AdvisorDeps) {
	return {
		ask: AskAdvisor({
			gateway: deps.gateway,
			riding: deps.riding,
			tools: [...INSPECT_TOOL_SCHEMAS, ...WRITE_TOOL_SCHEMAS],
			handlers: {
				...inspectHandlers(deps.inspect),
				...writeHandlers({ ...deps.commands, model: deps.model })
			},
			readAttachment: readAttachment(deps.attachment),
			systemPrompt: () => advisorPrompt({ ...deps.today(), canSuggest: true })
		}),
		accept: AcceptProposal(deps.commands, deps.riding)
	};
}

/** The advisor operations composition exposes to the chat page. */
export type AdvisorApp = ReturnType<typeof advisor>;
