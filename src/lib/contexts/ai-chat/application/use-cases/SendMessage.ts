// SPDX-License-Identifier: Apache-2.0
import type { LlmGateway } from '../../domain/ports';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/**
 * Prepare the exact text supplied to the advisory gateway. Only caller-selected sports
 * add context; opening a workout or completing a session does not select history for chat.
 */
export function buildPrompt(
	question: string,
	selected: readonly SportId[],
	registry: SportRegistry = SPORTS
): Result<string> {
	// Resolve aliases before deduplication so one sport cannot appear twice under legacy IDs.
	const labels = new Set<string>();
	for (const id of selected) {
		const sport = getSport(id, registry);
		if (!sport.ok) return sport;
		labels.add(`${sport.value.label} (${sport.value.unit === 'pace' ? 'min/km' : 'W'})`);
	}
	const prompt = labels.size
		? `Sport: ${[...labels].join(', ')}. Keep thresholds separate. Give read-only advice; do not change plans, workouts or targets.\n${question}`
		: question;
	// The limit is on the complete UTF-8 request, including the prefix, not JavaScript characters.
	return new TextEncoder().encode(prompt).length > 16_384
		? err('Request exceeds 16 KB. Shorten your question.')
		: ok(prompt);
}

/** Stream either a local validation failure or gateway chunks. Invalid input never reaches the gateway. */
export const SendMessage = (gateway: LlmGateway, registry: SportRegistry = SPORTS) =>
	async function* (question: string, selected: readonly SportId[] = []) {
		const prompt = buildPrompt(question, selected, registry);
		if (!prompt.ok) yield prompt;
		else yield* gateway.stream(prompt.value);
	};
