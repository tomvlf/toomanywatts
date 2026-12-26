// SPDX-License-Identifier: Apache-2.0
/**
 * @file What a chat, a question to the model and a suggested change look like. A "tool" is something the
 * model can ask the app to do, such as reading the calendar.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';

/** What came of a change the advisor suggested. Only the athlete's own button sets it. */
export type ProposalOutcome = 'open' | 'changed' | 'refused' | 'undone';

/** Something that was read on this device and sent for an answer: "Your calendar", "21 Dec to 3 Jan". */
export type Sent = Readonly<{ name: string; detail?: string }>;

/** One message of a chat. The extra fields are absent on messages saved before they existed. */
export type Message = Readonly<{
	/** What was said. */
	text: string;
	/** Who said it: the athlete or the model. */
	role: 'user' | 'assistant';
	/** The name of the item the athlete attached to the question. */
	about?: string;
	/** What was sent for this answer besides the chat itself. */
	used?: readonly Sent[];
	/** The change this answer suggested, in words, and what the athlete did with it. */
	proposed?: Readonly<{ summary: string; outcome: ProposalOutcome }>;
}>;
/** One chat with the AI advisor: its messages in order. */
export type Conversation = Readonly<{
	/** The unique name of the chat. */
	id: string;
	/** The messages, oldest first. */
	messages: readonly Message[];
	/** Epoch ms of the last message. */
	updatedAt?: number;
}>;

/**
 * The only AI origin this context contacts. The production CSP (`scripts/finalize.mjs`)
 * admits it in `connect-src`, and `tests/agentic/csp.test.ts` keeps the two in step.
 */
export const MISTRAL_ORIGIN = 'https://api.mistral.ai';
/** The base URL of the Mistral API. */
export const MISTRAL_API = `${MISTRAL_ORIGIN}/v1`;
/**
 * The model a new connection starts with; the athlete can pick another at connect time.
 * Defaults to the small tier: it supports tool calling and costs a fraction of the
 * large tier per token, which matters because every tool round resends the conversation.
 */
export const DEFAULT_AI_MODEL = 'mistral-small-latest';
/** The provider this context implements first; the key store keys on it. */
export type AiProvider = 'mistral';

/** What the app may show about the link: never the key itself. */
export type AiConnection = Readonly<{
	/** The company that runs the model. */
	provider: AiProvider;
	/** The model that answers. */
	model: string;
	/** When the key was saved, in Unix milliseconds. */
	connectedAt: number;
	/** The key's last four characters, so the athlete can tell keys apart. */
	keyHint: string;
}>;

/** The stored link, key included. Only the gateway and the store read `key`. */
export type StoredAiConnection = AiConnection & Readonly<{ key: string }>;

/** Mistral keys are short tokens; refuse anything that cannot be one before sending it. */
export function parseAiKey(raw: string): Result<string> {
	const key = raw.trim();
	if (!key) return err('Enter your Mistral API key.');
	if (key.length > 200 || !/^[\x21-\x7e]+$/.test(key))
		return err('That does not look like a Mistral API key: copy it from console.mistral.ai.');
	return ok(key);
}

/** The last four characters of an API key: enough to recognise it, never the key itself. */
export const keyHint = (key: string): string => key.slice(-4);

/** One tool invocation the model asked for; arguments stay a JSON string until validated. */
export type ToolCall = Readonly<{ id: string; name: string; arguments: string }>;

/** One message in the advisor exchange, in the shape the provider API expects. */
export type ChatMessage = Readonly<{
	/** Who said it; "system" are the app's own instructions. */
	role: 'system' | 'user' | 'assistant' | 'tool';
	/** What was said. */
	content: string;
	/** Set on tool-result messages, naming the call they answer. */
	toolCallId?: string;
	/** Set on the assistant message that requested tool calls. */
	toolCalls?: readonly ToolCall[];
}>;

/** A tool the model may call; `parameters` is a JSON Schema object. */
export type ToolSchema = Readonly<{
	/** The name by which the model asks for it. */
	name: string;
	/** What it does, in words for the model. */
	description: string;
	/** What the model must fill in. */
	parameters: unknown;
	/** Write tools change local data; the runtime caps how many may run per question. */
	write?: boolean;
}>;

/**
 * A plan or a plan change the advisor suggests. Nothing is saved until the athlete accepts it;
 * `id` is the tool call and `model` who made it, both for the audit.
 */
export type Proposal = Readonly<{ id: ID; model: string }> &
	/** A change to the plan. */
	(
		| Readonly<{ kind: 'revise'; command: RevisePlanCommand }>
		/** A new plan. */
		| Readonly<{ kind: 'create'; command: CreatePlanCommand }>
	);

/** One item of the advisor's answer: streamed text, a tool-activity marker or a suggestion. */
export type AdvisorPart =
	/** A piece of the answer. */
	| Readonly<{ kind: 'text'; text: string }>
	/** The model asked for something, and whether that worked. */
	| Readonly<{ kind: 'tool'; name: string; ok: boolean; sent?: Sent }>
	/** A change for the athlete to decide on. */
	| Readonly<{ kind: 'proposal'; proposal: Proposal }>;

/** One explicitly attached item; never history by default. */
export type AttachmentRef = Readonly<{ kind: 'workout' | 'plan' | 'activity'; id: ID }>;

/** What one ask may carry besides the question. */
export type AskOptions = Readonly<{
	/** The item the athlete attached. */
	attachment?: AttachmentRef;
	/** The earlier messages of this chat, never of another one. */
	history?: readonly ChatMessage[];
	/** Stops the answer: the request ends and nothing more is read or sent. */
	signal?: AbortSignal;
}>;

/**
 * The planning mode the athlete explicitly chose. Required on every create_plan
 * call and never inferred from the goal name: 'legacy' plans from weekly
 * availability minutes plus a periodization; 'goal-directed' plans from an
 * owner-approved goal template and weekdays only.
 */
export type PlanningMode = 'legacy' | 'goal-directed';

/** The advisor's legacy plan request: weekly minutes plus a periodization template. */
export type LegacyCreatePlanCommand = Readonly<{
	/** The kind of plan. */
	planningMode: 'legacy';
	/** The event: its name, its day and how important it is. */
	goal: Readonly<{ name: string; date: string; priority: 'A' | 'B' | 'C' }>;
	/** The first day of the plan. */
	startDate: string;
	/** The days the athlete can train, and how long. */
	availability: readonly Readonly<{ weekday: number; minutes: number; sport?: string }>[];
	/** How the weeks build up. */
	periodization: 'linear' | 'block' | 'reverse-linear' | 'polarized' | 'pyramidal';
	/** Minutes per week; missing means the days decide. */
	weeklyMinutes?: number;
	/** Why the model suggests it. */
	reason: string;
}>;

/**
 * The advisor's goal-directed plan request. The athlete picks an owner-approved
 * template explicitly by id; the goal's sport comes from that template. Availability
 * carries weekdays only — no minutes, periodization or weeklyMinutes.
 */
export type GoalDirectedCreatePlanCommand = Readonly<{
	/** The kind of plan. */
	planningMode: 'goal-directed';
	/** The event: its name, its day and how important it is. */
	goal: Readonly<{ name: string; date: string; priority: 'A' | 'B' | 'C' }>;
	/** Owner-approved goal template id; an unknown id fails with goal-template-unavailable. */
	templateId: string;
	/** The first day of the plan. */
	startDate: string;
	/** IANA time zone name the goal's days belong to, e.g. 'Europe/Paris'. */
	timeZone: string;
	/** The days the athlete can train. */
	availability: readonly Readonly<{ weekday: number; sport?: string }>[];
	/** Why the model suggests it. */
	reason: string;
}>;

/** The advisor's request to create a plan; composition maps it to Coaching's input. */
export type CreatePlanCommand = LegacyCreatePlanCommand | GoalDirectedCreatePlanCommand;

/** One change to a planned session: another workout, another day, both, or leaving it out. */
export type RevisePlanChange = Readonly<{
	/** The unique name of the planned session. */
	sessionId: string;
	/** The other workout; missing means it stays the same. */
	workoutId?: string;
	/** ISO day. */
	to?: string;
	/** True leaves the session out. */
	skip?: boolean;
}>;

/** The advisor's request to change planned sessions in an existing plan. */
export type RevisePlanCommand = Readonly<{
	/** The unique name of the plan. */
	planId: string;
	/** The version of the plan the model has read; an older one is refused. */
	expectedRevision: number;
	/** The changes, in order. */
	changes: readonly RevisePlanChange[];
	/** Why the model suggests it. */
	reason: string;
}>;
