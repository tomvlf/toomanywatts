// SPDX-License-Identifier: Apache-2.0
import type { Reader, ClockPort, Result } from '$lib/shared-kernel/types';
import type { Conversation } from './model';
/** The current time, injected so tests can fix it. */
export type Clock = ClockPort;
/** Read access to saved conversations. */
export type ChatRepository = Reader<Conversation>;
/** The only way chat text leaves the device: one explicit request to the LLM, streamed back. */
export interface LlmGateway {
	/** Yield text incrementally so a failure after partial output is still visible to the panel. */
	stream(prompt: string): AsyncIterable<Result<string>>;
}
/** Replay ordered chunks and failures without contacting a provider or loading a conversation. */
export const scriptedGateway = (chunks: Result<string>[]): LlmGateway => ({
	/** Start at the first scripted response on every request, even after a cancelled read. */
	async *stream() {
		yield* chunks;
	}
});
