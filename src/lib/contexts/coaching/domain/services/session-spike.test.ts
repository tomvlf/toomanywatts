// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GeneratePlanInput, PlanningEvidence, WorkoutReference } from '../model';
import { buildSeasonPlan } from './season-planner';

const generatedAt = Date.parse('2026-01-01T08:00Z');
const run = { sport: 'run', loadMethod: 'rTSS' } as const;
const evidence = (overrides: Partial<PlanningEvidence> = {}): PlanningEvidence => ({
	...run,
	asOf: '2026-01-01',
	sufficiency: 'limited',
	ftpWatts: null,
	recentWeeklyMinutes: 120,
	recentWeeklyTss: null,
	longestSessionMinutes: 40,
	...overrides
});
const input = (history: PlanningEvidence, sport = 'run'): GeneratePlanInput => ({
	id: 'spike',
	goal: { id: 'race', name: 'Half marathon', date: '2026-03-01', priority: 'B' },
	startDate: '2026-01-01',
	availability: [{ weekday: 0, minutes: 180, sport }],
	weeklyMinutes: 300,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: history
});
const easy = (sport: 'run' | 'ride', minutes: number): WorkoutReference => ({
	id: `${sport}-${minutes}`,
	sport,
	loadMethod: sport === 'run' ? 'rTSS' : 'powerTSS',
	minutes,
	intensity: 'easy',
	estimatedTss: null
});
const runs = [44, 45, 66, 67, 120].map((minutes) => easy('run', minutes));

function firstSession(history: PlanningEvidence, catalog = runs, sport = 'run') {
	const result = buildSeasonPlan(input(history, sport), catalog, generatedAt);
	if (!result.ok) throw Error(result.error);
	return result.value.weeks[0].sessions[0];
}

it('caps a session at 110% of the measured 30-day longest, even with limited history', () => {
	const session = firstSession(evidence());
	expect(session.workoutId).toBe('run-44');
	const reason = session.appliedRules.find((item) => item.id === 'session-spike-cap')?.explanation;
	expect(reason).toContain('110% of the longest run of the prior 30 days');
	expect(reason).toContain('Frandsen');
	expect(reason).toContain('minutes stand in for distance');
	expect(reason).not.toContain('running finding');
});

it('uses a 60-minute planning reference when no recent duration is measured', () => {
	for (const history of [
		evidence({ longestSessionMinutes: null }),
		evidence({ asOf: '2025-11-30' }),
		evidence({ asOf: null, sufficiency: 'missing', recentWeeklyMinutes: null })
	]) {
		const session = firstSession(history);
		expect(session.workoutId).toBe('run-66');
		expect(
			session.appliedRules.find((item) => item.id === 'session-spike-cap')?.explanation
		).toContain('60-minute planning reference');
	}
});

it('leaves a day empty rather than exceed the cap', () => {
	const result = buildSeasonPlan(
		{
			...input(evidence({ longestSessionMinutes: 30 })),
			availability: [
				{ weekday: 0, minutes: 180, sport: 'run' },
				{ weekday: 3, minutes: 30, sport: 'run' }
			]
		},
		[easy('run', 30), easy('run', 45), easy('run', 120)],
		generatedAt
	);
	if (!result.ok) throw Error(result.error);
	// Every session stays within 110% of the 30-minute longest run.
	const sessions = result.value.weeks[0].sessions;
	expect(sessions.length).toBeGreaterThan(0);
	expect(sessions.every((session) => session.minutes <= 33)).toBe(true);
});

it('applies the same cap to rides and says the evidence comes from running', () => {
	const ride = evidence({ sport: 'ride', loadMethod: 'powerTSS', longestSessionMinutes: 50 });
	const session = firstSession(
		ride,
		[55, 56, 90].map((minutes) => easy('ride', minutes)),
		'ride'
	);
	expect(session.workoutId).toBe('ride-55');
	expect(
		session.appliedRules.find((item) => item.id === 'session-spike-cap')?.explanation
	).toContain('applies the running finding as a conservative heuristic');
});

it('explains the ramp limit as a progression limit, not an injury threshold', () => {
	const result = buildSeasonPlan(input(evidence()), runs, generatedAt);
	if (!result.ok) throw Error(result.error);
	const ramp = result.value.appliedRules.find((item) => item.id === 'ramp-rate');
	expect(ramp?.explanation).toMatch(/not an injury threshold/);
});
