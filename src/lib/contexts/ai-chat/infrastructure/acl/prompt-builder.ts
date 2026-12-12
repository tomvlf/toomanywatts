import type { Message } from '../../domain/model';
export function buildPrompt(
	selected: readonly Message[],
	attachment?: { kind: 'workout' | 'activity' | 'plan'; id: string }
) {
	return JSON.stringify({ selected, attachment });
}
