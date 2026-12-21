// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';

/** Advisory messages carry text, not executable changes to plans or workout targets. */
export type Message = Readonly<{ text: string; role: 'user' | 'assistant' }>;
/** One chat with the AI advisor: its messages in order. */
export type Conversation = Readonly<{ id: string; messages: readonly Message[] }>;

/**
 * The only AI origin this context contacts. The production CSP (`scripts/finalize.mjs`)
 * admits it in `connect-src`, and `tests/agentic/csp.test.ts` keeps the two in step.
 */
export const MISTRAL_ORIGIN = 'https://api.mistral.ai';
/** The base URL of the Mistral API. */
export const MISTRAL_API = `${MISTRAL_ORIGIN}/v1`;
/** The model a new connection starts with; the athlete can pick another at connect time. */
export const DEFAULT_AI_MODEL = 'mistral-large-latest';
/** The provider this context implements first; the key store keys on it. */
export type AiProvider = 'mistral';

/** What the app may show about the link: never the key itself. */
export type AiConnection = Readonly<{
	provider: AiProvider;
	model: string;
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
