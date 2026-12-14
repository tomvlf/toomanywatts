// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GeneratePlanInput, PlanningEvidence, WorkoutReference } from '../model';
import { buildSeasonPlan } from './season-planner';

const generatedAt = Date.parse('2026-01-05T08:00Z');
const run = { sport: 'run', loadMethod: 'rTSS' } as const;
const history = (overrides: Partial<PlanningEvidence> = {}): PlanningEvidence => ({
	...run,
	asOf: '2026-01-04',
	sufficiency: 'supported',
	calibrated: true,
	ftpWatts: null,
	thresholdPaceSeconds: 250,
	thresholdPaceSource: 'estimated',
	recentWeeklyMinutes: 180,
	recentWeeklyTss: 150,
	longestSessionMinutes: 70,
	...overrides
});
const input = (evidence: PlanningEvidence): GeneratePlanInput => ({
	id: 'half',
	goal: { id: 'race', name: 'Half marathon', date: '2026-03-15', priority: 'B' },
	startDate: '2026-01-05',
	availability: [
		{ weekday: 2, minutes: 60, sport: 'run' },
		{ weekday: 4, minutes: 60, sport: 'run' },
		{ weekday: 6, minutes: 75, sport: 'run' }
	],
	weeklyMinutes: 240,
	volumeTier: 'low',
	periodization: 'linear',
	evidence
});
const workouts: WorkoutReference[] = [
	{
		...run,
		id: 'run-easy-45',
		minutes: 45,
		intensity: 'easy',
		estimatedTss: 35,
		emphasis: 'endurance'
	},
	{
		...run,
		id: 'run-easy-60',
		minutes: 60,
		intensity: 'easy',
		estimatedTss: 45,
		emphasis: 'endurance'
	},
	{
		...run,
		id: 'run-threshold',
		minutes: 50,
		intensity: 'hard',
		estimatedTss: 65,
		emphasis: 'threshold'
	}
];
const sessions = (evidence: PlanningEvidence) => {
	const result = buildSeasonPlan(input(evidence), workouts, generatedAt);
	if (!result.ok) throw Error(result.error);
	return result.value;
};

it('schedules hard runs once a threshold pace calibrates the running history', () => {
	const plan = sessions(history());
	const hard = plan.weeks.flatMap((week) => week.sessions).filter((s) => s.intensity === 'hard');
	expect(hard.length).toBeGreaterThan(0);
	expect(hard.every((s) => s.sport === 'run' && s.loadMethod === 'rTSS')).toBe(true);
	expect(plan.confidence).toBe('medium');
	expect(plan.appliedRules.map((rule) => rule.id)).toContain('estimated-threshold');
});

it('keeps runs easy without a threshold pace and does not note a typed one as estimated', () => {
	const uncalibrated = sessions(
		history({
			sufficiency: 'limited',
			calibrated: undefined,
			thresholdPaceSeconds: null,
			thresholdPaceSource: null
		})
	);
	expect(
		uncalibrated.weeks.flatMap((week) => week.sessions).every((s) => s.intensity === 'easy')
	).toBe(true);
	expect(uncalibrated.confidence).toBe('low');
	const typed = sessions(history({ thresholdPaceSource: 'entered' }));
	expect(typed.appliedRules.map((rule) => rule.id)).not.toContain('estimated-threshold');
});
