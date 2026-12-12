import type { Reader, ClockPort, Result } from '$lib/shared-kernel/types';
import type { Conversation } from './model';
export type Clock = ClockPort;
export type ChatRepository = Reader<Conversation>;
export interface LlmGateway {
	stream(prompt: string): AsyncIterable<Result<string>>;
}
export const scriptedGateway = (chunks: Result<string>[]): LlmGateway => ({
	async *stream() {
		yield* chunks;
	}
});
