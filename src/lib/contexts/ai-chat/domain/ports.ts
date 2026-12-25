// SPDX-License-Identifier: Apache-2.0
import type { ClockPort, Result, ID } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import type { Effort } from '$lib/shared-kernel/effort';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	AttachmentRef,
	ChatMessage,
	Conversation,
	CreatePlanCommand,
	Proposal,
	RevisePlanCommand,
	Sent,
	StoredAiConnection,
	ToolCall,
	ToolSchema
} from './model';

/** The current time, injected so tests can fix it. */
export type Clock = ClockPort;

/** One event the provider streams back: a text delta or a completed tool call. */
export type GatewayEvent =
	Readonly<{ kind: 'text'; text: string }> | Readonly<{ kind: 'tool'; call: ToolCall }>;

/**
 * The only way chat text leaves the device: one explicit request to the LLM, streamed
 * back. Tool calls are executed locally by the application layer, never by the gateway.
 */
export interface ToolGateway {
	stream(
		messages: readonly ChatMessage[],
		tools: readonly ToolSchema[],
		signal?: AbortSignal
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

/** What a tool gives back. */
export type ToolAnswer = Readonly<{
	/** The text that goes to the model. */
	content: string;
	/** What that text holds, in the athlete's words. */
	sent?: Sent;
	/** A plan or plan change for the athlete to accept or refuse. */
	proposal?: Proposal;
}>;

/** Executes one tool call locally; arguments arrive as a JSON string and are validated here. */
export type ToolHandler = (args: string, call: ToolCall) => Promise<Result<ToolAnswer>>;

/** The length and effort the advisor looks for; either may be left open. */
export type WorkoutWish = Readonly<{ minutes?: number; effort?: Effort }>;

/**
 * The read-only local data the inspect tools may read, bound by composition from other
 * contexts' public queries. Results cross as data (DTOs), never as live objects.
 */
export type InspectDeps = Readonly<{
	planCalendar(from: string, to: string): Promise<Result<unknown>>;
	workouts(sport: SportId, wish: WorkoutWish): Promise<Result<unknown>>;
	goalTemplates(): Promise<Result<unknown>>;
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

/** Puts the plan back as it was before one accepted change; it appends a revision of its own. */
export type UndoChange = () => Promise<Result<unknown>>;

/**
 * The plan commands composition binds from Coaching. A preview runs the same rules as the save
 * and writes nothing. Every write is audited there with the model and tool call; this context
 * never touches a foreign repository directly.
 */
export type AiCommandDeps = Readonly<{
	previewCreate(command: CreatePlanCommand): Promise<Result<unknown>>;
	previewRevise(command: RevisePlanCommand): Promise<Result<unknown>>;
	createPlan(
		command: CreatePlanCommand,
		toolCallId: string,
		model: string
	): Promise<Result<unknown>>;
	/** The way back is null when it is no longer known. */
	revisePlan(
		command: RevisePlanCommand,
		toolCallId: string,
		model: string
	): Promise<Result<UndoChange | null>>;
}>;

/** The chats kept on this device. */
export interface ChatRepository {
	/** Newest first. */
	list(): Promise<Result<readonly Conversation[]>>;
	save(chat: Conversation): Promise<Result<void>>;
	remove(id: ID): Promise<Result<void>>;
}

/** Newest chat first; chats saved before the time existed come last. */
export const newestFirst = (chats: readonly Conversation[]): readonly Conversation[] =>
	[...chats].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

/** In-memory chats, detached from the caller's objects. */
export function memoryChatRepository(initial: readonly Conversation[] = []): ChatRepository {
	const chats = new Map(initial.map((chat) => [chat.id, structuredClone(chat)]));
	return {
		list: async () => ok(newestFirst(structuredClone([...chats.values()]))),
		async save(chat) {
			chats.set(chat.id, structuredClone(chat));
			return ok(undefined);
		},
		async remove(id) {
			chats.delete(id);
			return ok(undefined);
		}
	};
}
