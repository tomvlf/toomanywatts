import type { GeneratePlanInput, Periodization, Phase } from '../model';
import { daysBetween } from './dates';

type Focus = 'base' | 'aerobic' | 'threshold' | 'vo2max' | 'race';
type Template = readonly Readonly<{ focus: Focus; share: number }>[];

// Adapted from enduragent's MIT-licensed PHASE_TEMPLATES; see ../../THIRD-PARTY.md.
export const PERIODIZATION_TEMPLATES: Readonly<Record<Periodization, Template>> = {
	linear: [
		{ focus: 'base', share: 0.45 },
		{ focus: 'threshold', share: 0.35 },
		{ focus: 'race', share: 0.2 }
	],
	block: [
		{ focus: 'aerobic', share: 0.3 },
		{ focus: 'threshold', share: 0.3 },
		{ focus: 'vo2max', share: 0.25 },
		{ focus: 'race', share: 0.15 }
	],
	'reverse-linear': [
		{ focus: 'vo2max', share: 0.45 },
		{ focus: 'aerobic', share: 0.35 },
		{ focus: 'race', share: 0.2 }
	],
	polarized: [
		{ focus: 'aerobic', share: 0.4 },
		{ focus: 'base', share: 0.35 },
		{ focus: 'threshold', share: 0.25 }
	],
	pyramidal: [
		{ focus: 'base', share: 0.35 },
		{ focus: 'aerobic', share: 0.3 },
		{ focus: 'threshold', share: 0.2 },
		{ focus: 'race', share: 0.15 }
	]
};

export function taperDays(input: GeneratePlanInput): number {
	const configured = { A: 14, B: 7, C: 3 }[input.goal.priority];
	return Math.max(
		1,
		Math.min(configured, Math.round(daysBetween(input.startDate, input.goal.date) / 4))
	);
}

export function phaseOnDate(input: GeneratePlanInput, date: string): Phase {
	const total = daysBetween(input.startDate, input.goal.date);
	const offset = daysBetween(input.startDate, date);
	if (daysBetween(date, input.goal.date) <= taperDays(input)) return 'taper';
	if (total < 21) return 'base';
	const week = Math.floor(offset / 7);
	// Do not stack a routine recovery week immediately before taper.
	if (week % 4 === 3 && total - week * 7 - 13 > taperDays(input)) return 'recovery';
	const fraction = offset / (total - taperDays(input));
	let boundary = 0;
	for (const stage of PERIODIZATION_TEMPLATES[input.periodization]) {
		boundary += stage.share;
		if (fraction < boundary) {
			return stage.focus === 'base' || stage.focus === 'aerobic'
				? 'base'
				: stage.focus === 'race'
					? 'peak'
					: 'build';
		}
	}
	return 'peak';
}
