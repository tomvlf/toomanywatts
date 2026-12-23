// SPDX-License-Identifier: Apache-2.0
import type { ClockPort, Result, ID } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	AttachmentRef,
	ChatMessage,
	CreatePlanCommand,
	RevisePlanCommand,
	StoredAiConnection,
	ToolCall,
	ToolSchema
} from './model';

/** The current time, injected so tests can fix it. */
export type Clock = ClockPort;

/** One event the provider streams back: a text delta or a completed tool call. */
export type GatewayEvent =
	| Readonly<{ kind: 'text'; text: string }>
	| Readonly<{ kind: 'tool'; call: ToolCall }>;

/**
 * The only way chat text leaves the device: one explicit request to the LLM, streamed
 * back. Tool calls are executed locally by the application layer, never by the gateway.
 */
export interface ToolGateway {
	stream(
		messages: readonly ChatMessage[],
		tools: readonly ToolSchema[]
	): AsyncIterable<Result<GatewayEvent>>;
}

/** Replay ordered events and failures without contacting a provider. */
export const scriptedToolGateway = (events: Result<GatewayEvent>[]): ToolGateway => ({
	async *stream() {
		yield* events;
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

/** In-memory model catalog, co-located with the port like the other contexts' fakes. */
export const memoryAiModelCatalog = (
	models: readonly string[] = []
): AiModelCatalog & { calls: string[] } => {
	const calls: string[] = [];
	return {
		calls,
		async list(key) {
			calls.push(key);
			return ok(models);
		}
	};
};

/** Executes one tool call locally; arguments arrive as a JSON string and are validated here. */
export type ToolHandler = (args: string, call: ToolCall) => Promise<Result<string>>;

/**
 * The read-only local data the inspect tools may read, bound by composition from other
 * contexts' public queries. Results cross as data (DTOs), never as live objects.
 */
export type InspectDeps = Readonly<{
	planCalendar(from: string, to: string): Promise<Result<unknown>>;
	workoutCatalog(sport: SportId): Promise<Result<unknown>>;
	activityDetail(id: ID): Promise<Result<unknown>>;
	planningHistory(): Promise<Result<unknown>>;
}>;

/** Reads one explicitly attached item as JSON text; the disclosure names what is sent. */
export type AttachmentReader = (ref: AttachmentRef) => Promise<Result<string>>;

/** The local readers an attachment serialize needs, bound by composition. */
export type AttachmentDeps = Readonly<{
	getWorkout(id: ID): Promise<Result<unknown>>;
	activityDetail(id: ID): Promise<Result<unknown>>;
	planCalendar(from: string, to: string): Promise<Result<unknown>>;
	/** Today as an ISO day (YYYY-MM-DD), from the injected clock. */
	today(): string;
}>;

/**
 * The write commands composition binds from Coaching. Every write is audited there with
 * the model and tool call; this context never touches a foreign repository directly.
 */
export type AiCommandDeps = Readonly<{
	createPlan(
		command: CreatePlanCommand,
		toolCallId: string,
		model: string
	): Promise<Result<unknown>>;
	revisePlan(
		command: RevisePlanCommand,
		toolCallId: string,
		model: string
	): Promise<Result<unknown>>;
}>;
