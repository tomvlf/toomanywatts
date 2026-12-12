import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import type { StepTarget, WorkoutStep } from './dto';
import { targetKinds } from '../domain/services/targets';

export function editorSports(registry: SportRegistry = SPORTS) {
	return Object.values(registry).map((sport) => ({
		id: sport.id,
		label: sport.label,
		kinds: targetKinds(sport)
	}));
}

export interface DraftStep {
	minutes?: number;
	kind: StepTarget['kind'];
	from: string;
	to: string;
}

function seconds(value: string) {
	const parts = /^(\d+):([0-5]\d)$/.exec(value);
	return parts ? Number(parts[1]) * 60 + Number(parts[2]) : NaN;
}

function integer(value: string) {
	return /^\d+$/.test(value) ? Number(value) : NaN;
}

export function draftStep({ minutes, kind, from, to }: DraftStep): WorkoutStep {
	const target: StepTarget =
		kind === 'pace'
			? { kind, min: seconds(from), max: seconds(to) }
			: kind === 'hr'
				? { kind, min: integer(from), max: integer(to) }
				: { kind, watts: integer(from) };
	return { minutes: minutes ?? NaN, target };
}
