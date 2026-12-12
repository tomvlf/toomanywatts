// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GeneratePlanInput, PlanningEvidence } from '../dto';
import { planningEvidenceFor, withPlanningEvidence } from './planning-history';

const missing: PlanningEvidence = {
	asOf: null,
	sufficiency: 'missing',
	ftpWatts: null,
	recentWeeklyMinutes: null,
	recentWeeklyTss: null,
	longestSessionMinutes: null
};
const input: GeneratePlanInput = {
	id: 'plan',
	goal: { id: 'goal', name: 'Fondo', date: '2027-03-01', priority: 'B' },
	startDate: '2026-12-14',
	availability: [{ weekday: 1, minutes: 120, sport: 'ride' }],
	weeklyMinutes: 240,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: missing
};

it('selects the ride history matching the request method before other methods', () => {
	const power: PlanningEvidence = {
		sport: 'ride',
		loadMethod: 'powerTSS',
		asOf: '2026-12-05',
		sufficiency: 'supported',
		ftpWatts: 250,
		recentWeeklyMinutes: 150,
		recentWeeklyTss: 95,
		longestSessionMinutes: 180
	};
	const heartRate: PlanningEvidence = {
		sport: 'ride',
		loadMethod: 'hrTSS',
		asOf: '2026-12-05',
		sufficiency: 'limited',
		ftpWatts: 250,
		recentWeeklyMinutes: 150,
		recentWeeklyTss: 40,
		longestSessionMinutes: 180
	};
	const history = [heartRate, power];
	// The untagged request means legacy ride powerTSS.
	expect(planningEvidenceFor(history, 'ride', 'powerTSS')).toEqual(power);
	// A sport recorded only with another method still reports its real history.
	expect(planningEvidenceFor([heartRate], 'ride', 'powerTSS')).toEqual(heartRate);
	expect(planningEvidenceFor(history, 'run', 'rTSS')).toBeNull();
});

it('replaces the placeholder evidence with saved history for the requested sport', () => {
	const evidence: PlanningEvidence = {
		sport: 'ride',
		loadMethod: 'powerTSS',
		asOf: '2026-12-05',
		sufficiency: 'supported',
		ftpWatts: 250,
		recentWeeklyMinutes: 150,
		recentWeeklyTss: 95,
		longestSessionMinutes: 180
	};
	expect(withPlanningEvidence(input, [evidence])).toEqual({ ...input, evidence });
});

it('leaves the request untouched when the sport has no saved history', () => {
	const runHistory: PlanningEvidence = {
		sport: 'run',
		loadMethod: 'rTSS',
		asOf: '2026-12-05',
		sufficiency: 'limited',
		ftpWatts: null,
		recentWeeklyMinutes: 45,
		recentWeeklyTss: 60,
		longestSessionMinutes: 45
	};
	expect(withPlanningEvidence(input, [runHistory])).toBe(input);
	expect(withPlanningEvidence(input, [])).toBe(input);
});
