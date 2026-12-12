import type { LlmGateway } from '../../domain/ports';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';

export function buildPrompt(
	question: string,
	selected: readonly SportId[],
	registry: SportRegistry = SPORTS
): Result<string> {
	const labels = new Set<string>();
	for (const id of selected) {
		const sport = getSport(id, registry);
		if (!sport.ok) return sport;
		labels.add(`${sport.value.label} (${sport.value.unit === 'pace' ? 'min/km' : 'W'})`);
	}
	const prompt = labels.size
		? `Sport: ${[...labels].join(', ')}. Keep thresholds separate. Give read-only advice; do not change plans, workouts or targets.\n${question}`
		: question;
	return new TextEncoder().encode(prompt).length > 16_384
		? err('Request exceeds 16 KB. Shorten your question.')
		: ok(prompt);
}

export const SendMessage = (gateway: LlmGateway, registry: SportRegistry = SPORTS) =>
	async function* (question: string, selected: readonly SportId[] = []) {
		const prompt = buildPrompt(question, selected, registry);
		if (!prompt.ok) yield prompt;
		else yield* gateway.stream(prompt.value);
	};
