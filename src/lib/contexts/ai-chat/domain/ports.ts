// SPDX-License-Identifier: Apache-2.0
import type { Reader, ClockPort, Result } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import type { Conversation, StoredAiConnection } from './model';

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

/** True while a ride session runs; the gateway refuses every request then, before any I/O. */
export type RideInProgress = () => boolean;

/** The link and its key in this browser only: never in IndexedDB or backups. */
export interface AiKeyStore {
	read(): Result<StoredAiConnection | null>;
	write(connection: StoredAiConnection): Result<void>;
	clear(): Result<void>;
}

/** In-memory fake: isolates stored data and needs no browser storage. */
export function memoryAiKeyStore(initial: StoredAiConnection | null = null): AiKeyStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		write(connection) {
			stored = connection;
			return ok(undefined);
		},
		clear() {
			stored = null;
			return ok(undefined);
		}
	};
}

/** Proves a key works and lists the models it may use; implemented by the provider gateway. */
export interface AiModelCatalog {
	list(key: string): Promise<Result<readonly string[]>>;
}
