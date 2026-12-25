// SPDX-License-Identifier: Apache-2.0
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
import { AskAdvisor, WRITE_SYSTEM_PROMPT } from './application/use-cases/AskAdvisor';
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
	/** Write commands bound from Coaching; absent keeps the advisor read-only. */
	commands?: AiCommandDeps;
	/** The saved connection's model, for the audit source; absent reports 'unknown'. */
	model?: () => string;
}>;

/** Compose the tool-enabled ask operation; tools execute locally through bound handlers. */
export function advisor(deps: AdvisorDeps) {
	const tools = deps.commands
		? [...INSPECT_TOOL_SCHEMAS, ...WRITE_TOOL_SCHEMAS]
		: INSPECT_TOOL_SCHEMAS;
	const handlers = {
		...inspectHandlers(deps.inspect),
		...(deps.commands
			? writeHandlers({ ...deps.commands, model: deps.model ?? (() => 'unknown') })
			: {})
	};
	return {
		ask: AskAdvisor({
			gateway: deps.gateway,
			riding: deps.riding,
			tools,
			handlers,
			readAttachment: readAttachment(deps.attachment),
			systemPrompt: deps.commands ? WRITE_SYSTEM_PROMPT : undefined
		})
	};
}

/** The tool-enabled advisor operation composition exposes to the chat UI. */
export type AdvisorApp = ReturnType<typeof advisor>;
