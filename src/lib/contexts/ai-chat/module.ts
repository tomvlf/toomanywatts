// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import type {
	AttachmentDeps,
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
import { AskAdvisor } from './application/use-cases/AskAdvisor';
import { readAiConnection } from './application/queries/connection';
import { INSPECT_TOOL_SCHEMAS, inspectHandlers, readAttachment } from './infrastructure/acl/advisor-tools';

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

/** The AI advisor operations composition exposes to the settings UI. */
export type AiChatApp = ReturnType<typeof aiChat>;

/** What the tool-enabled advisor needs on top of the settings surface. */
export type AdvisorDeps = Readonly<{
	gateway: ToolGateway;
	riding: RideInProgress;
	inspect: InspectDeps;
	attachment: AttachmentDeps;
	/** Write-enabled prompt once write tools are bound; defaults to read-only advice. */
	systemPrompt?: string;
}>;

/** Compose the tool-enabled ask operation; tools execute locally through bound handlers. */
export function advisor(deps: AdvisorDeps) {
	return {
		ask: AskAdvisor({
			gateway: deps.gateway,
			riding: deps.riding,
			tools: INSPECT_TOOL_SCHEMAS,
			handlers: inspectHandlers(deps.inspect),
			readAttachment: readAttachment(deps.attachment),
			systemPrompt: deps.systemPrompt
		})
	};
}

/** The tool-enabled advisor operation composition exposes to the chat UI. */
export type AdvisorApp = ReturnType<typeof advisor>;
