// SPDX-License-Identifier: Apache-2.0
import type { Reader, ClockPort, Result } from '$lib/shared-kernel/types';
import type { Conversation } from './model';
export type Clock = ClockPort;
export type ChatRepository = Reader<Conversation>;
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
