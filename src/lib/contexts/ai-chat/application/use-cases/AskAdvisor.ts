// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the model a question. The model can ask the app for data, which the app reads on this device
 * and sends back, until the model has its answer.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	AdvisorPart,
	AskOptions,
	ChatMessage,
	ToolCall,
	ToolSchema
} from '../../domain/model';
import type {
	AttachmentReader,
	RideInProgress,
	ToolGateway,
	ToolHandler
} from '../../domain/ports';

/** Tool rounds per question are capped so a confused model cannot loop forever. */
export const MAX_TOOL_ROUNDS = 6;
/** Plan suggestions per question are capped, so a confused model cannot go on proposing. */
export const MAX_WRITES = 3;

/** What asking needs. */
type Deps = Readonly<{
	/** Sends the question. */
	gateway: ToolGateway;
	/** What the model may ask for. */
	tools: readonly ToolSchema[];
	/** What the app does for each of those. */
	handlers: Readonly<Record<string, ToolHandler>>;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
	/** Reads the item the athlete attached. */
	readAttachment: AttachmentReader;
	/** Made anew for every question, because it names today. */
	systemPrompt: () => string;
	/** The most rounds for one question; tests use fewer. */
	maxRounds?: number;
	/** The most suggestions for one question; tests use fewer. */
	maxWrites?: number;
}>;

/**
 * Ask the advisor one question, running the tool loop locally: streamed text goes straight
 * to the panel, tool calls execute through the bound handlers and their results go
 * back to the model. A plan change comes out as a suggestion and saves nothing. Every request
 * is user-initiated; a ride blocks it before any I/O, and the signal ends it at once.
 */
export const AskAdvisor = (deps: Deps) =>
	async function* (question: string, options: AskOptions = {}): AsyncIterable<Result<AdvisorPart>> {
		if (deps.riding()) {
			yield err('AI is unavailable during a ride.');
			return;
		}
		const { signal } = options;
		const messages: ChatMessage[] = [
			{ role: 'system', content: deps.systemPrompt() },
			...(options.history ?? []),
			{ role: 'user', content: question }
		];
		if (options.attachment) {
			const read = await deps.readAttachment(options.attachment);
			if (!read.ok) {
				yield read;
				return;
			}
			messages.push({
				role: 'user',
				content: `Attached ${options.attachment.kind} ${options.attachment.id}:\n${read.value}`
			});
		}
		const maxRounds = deps.maxRounds ?? MAX_TOOL_ROUNDS;
		const maxWrites = deps.maxWrites ?? MAX_WRITES;
		const writeTools = new Set(deps.tools.filter((tool) => tool.write).map((tool) => tool.name));
		let writes = 0;
		for (let round = 1; ; round++) {
			if (round > maxRounds) {
				yield err('The advisor stopped: too many tool rounds in one question.');
				return;
			}
			const calls: ToolCall[] = [];
			let text = '';
			for await (const event of deps.gateway.stream(messages, deps.tools, signal)) {
				if (signal?.aborted) return;
				if (!event.ok) {
					yield event;
					return;
				}
				if (event.value.kind === 'text') {
					text += event.value.text;
					yield ok({ kind: 'text', text: event.value.text });
				} else calls.push(event.value.call);
			}
			if (!calls.length || signal?.aborted) return;
			messages.push({ role: 'assistant', content: text, toolCalls: calls });
			for (const call of calls) {
				if (writeTools.has(call.name) && ++writes > maxWrites) {
					yield err('The advisor stopped: too many plan suggestions in one question.');
					return;
				}
				const handler = deps.handlers[call.name];
				const result = handler
					? await handler(call.arguments, call)
					: err(`Unknown tool: ${call.name}`);
				messages.push({
					role: 'tool',
					toolCallId: call.id,
					content: result.ok ? result.value.content : `Error: ${result.error}`
				});
				if (signal?.aborted) return;
				const sent = result.ok ? result.value.sent : undefined;
				yield ok({ kind: 'tool', name: call.name, ok: result.ok, ...(sent && { sent }) });
				if (result.ok && result.value.proposal)
					yield ok({ kind: 'proposal', proposal: result.value.proposal });
			}
		}
	};
