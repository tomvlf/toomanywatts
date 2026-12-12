// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { registerSports, SPORTS } from '$lib/shared-kernel/sports';
import type { AdaptationRecording, GeneratePlanInput, WorkoutReference } from '../model';
import { adaptPlan } from './adaptive';
import { daysBetween } from './dates';
import { buildSeasonPlan } from './season-planner';

const generatedAt = Date.parse('2026-01-01T08:00Z');
const run = { sport: 'run', loadMethod: 'rTSS' } as const;
const input: GeneratePlanInput = {
	id: 'mixed',
	goal: { id: 'event', name: 'Duathlon', date: '2026-03-01', priority: 'A' },
	startDate: '2026-01-01',
	availability: [
		{ weekday: 4, minutes: 30, sport: 'Run' },
		{ weekday: 5, minutes: 30 },
		{ weekday: 6, minutes: 30, sport: 'Ride' }
	],
	weeklyMinutes: 90,
	volumeTier: 'low',
	periodization: 'reverse-linear',
	evidence: {
		asOf: '2026-01-01',
		sufficiency: 'supported',
		ftpWatts: 220,
		recentWeeklyMinutes: 60,
		recentWeeklyTss: 48,
		longestSessionMinutes: 30
	},
	sportEvidence: [
		{
			...run,
			calibrated: true,
			asOf: '2026-01-01',
			sufficiency: 'supported',
			ftpWatts: null,
			recentWeeklyMinutes: 30,
			recentWeeklyTss: 30,
			longestSessionMinutes: 30
		}
	]
};
const workouts: WorkoutReference[] = [
	{ id: 'easy-ride', minutes: 30, intensity: 'easy', estimatedTss: 18 },
	{ id: 'hard-ride', minutes: 30, intensity: 'hard', estimatedTss: 30 },
	{ ...run, id: 'easy-run', minutes: 20, intensity: 'easy', estimatedTss: 12 },
	{ ...run, id: 'hard-run', minutes: 30, intensity: 'hard', estimatedTss: 30 },
	{
		sport: 'run',
		loadMethod: 'hrTSS',
		id: 'easy-hr',
		minutes: 30,
		intensity: 'easy',
		estimatedTss: 10
	}
];
function generate(overrides: Partial<GeneratePlanInput> = {}) {
	const result = buildSeasonPlan({ ...input, ...overrides }, workouts, generatedAt);
	if (!result.ok) throw Error(result.error);
	return result.value;
}

it('shares weekly time and hard-session spacing while enforcing separate load ceilings', () => {
	const plan = generate();
	expect(plan.weeks[0]).toMatchObject({
		targetMinutes: 90,
		scheduledMinutes: 90,
		targetTss: null,
		scheduledTss: null,
		sportLoads: [
			{ sport: 'ride', loadMethod: 'powerTSS', targetTss: 48, scheduledTss: 48 },
			{ ...run, targetTss: 30, scheduledTss: 30 }
		],
		sessions: [
			{ ...run, workoutId: 'hard-run' },
			{ sport: 'ride', workoutId: 'easy-ride' },
			{ sport: 'ride', workoutId: 'hard-ride' }
		]
	});
	let lastHard: string | undefined;
	for (const week of plan.weeks) {
		expect(week.scheduledMinutes).toBeLessThanOrEqual(week.targetMinutes);
		for (const load of week.sportLoads!)
			expect(load.scheduledTss).toBeLessThanOrEqual(load.targetTss!);
		const hard = week.sessions.filter((session) => session.intensity === 'hard');
		expect(hard.length).toBeLessThanOrEqual(week.phase === 'taper' ? 1 : 2);
		for (const session of hard) {
			if (lastHard) expect(daysBetween(lastHard, session.date)).toBeGreaterThanOrEqual(2);
			lastHard = session.date;
		}
	}
});

it('never uses cycling FTP to authorize or estimate a run', () => {
	const plan = generate({
		sportEvidence: [{ ...input.sportEvidence![0], calibrated: false, ftpWatts: 250 }]
	});
	expect(plan.confidence).toBe('low');
	expect(plan.weeks[0].sessions[0]).toMatchObject({
		sport: 'run',
		intensity: 'easy',
		estimatedTss: null,
		loadMethod: 'none'
	});
	expect(plan.weeks[0].sportLoads?.[1].targetTss).toBeNull();
});

it('uses a supplied descriptor without hardcoding sport IDs or assuming cycling thresholds', () => {
	const registry = registerSports({ ...SPORTS.run, id: 'hike', label: 'Hike', load: 'hrTSS' });
	if (!registry.ok) throw Error(registry.error);
	const candidate: GeneratePlanInput = {
		...input,
		availability: [{ weekday: 4, minutes: 30, sport: 'hike' }],
		sportEvidence: [{ ...input.sportEvidence![0], sport: 'hike', loadMethod: 'hrTSS' }]
	};
	const catalog = [{ ...workouts[4], sport: 'hike' }];
	expect(buildSeasonPlan(candidate, catalog, generatedAt).ok).toBe(false);
	const result = buildSeasonPlan(candidate, catalog, generatedAt, registry.value);
	expect(result.ok && result.value.weeks[0].sessions[0]).toMatchObject({
		sport: 'hike',
		loadMethod: 'hrTSS',
		estimatedTss: 10
	});
});

const recording: AdaptationRecording = {
	...run,
	id: 'recording',
	recordedAt: Date.parse('2026-01-07T12:00Z'),
	plannedSessionId: null,
	durationMinutes: 40,
	tss: 46,
	zoneMinutesTotal: null,
	z1z2Minutes: null,
	z4plusMinutes: null,
	z5plusMinutes: null,
	sessionRpe: 4
};

function adapt(recordings: AdaptationRecording[], catalog = workouts) {
	const result = adaptPlan({
		plan: generate(),
		at: Date.parse('2026-01-08T08:00Z'),
		evidence: { recordings, recordingsComplete: true, wellness: [], wellnessComplete: false },
		workouts: catalog,
		confirmedMissedSessionIds: []
	});
	if (!result.ok) throw Error(result.error);
	return result.value;
}

it('uses actual run load for global reductions and substitutes only a comparable easy run', () => {
	const result = adapt([recording]);
	expect(result.appliedRules.map((item) => item.id)).toEqual(
		expect.arrayContaining(['guardrail-yesterday-hard', 'guardrail-weekly-load-spike'])
	);
	expect(result.plan.weeks[1].sessions[0]).toMatchObject({
		...run,
		workoutId: 'easy-run',
		intensity: 'easy',
		estimatedTss: 12
	});
	const next = result.plan.weeks[2];
	expect(next.targetTss).toBeNull();
	expect(next.scheduledTss).toBeNull();
	const original = generate().weeks[2];
	for (const [i, load] of next.sportLoads!.entries()) {
		expect(load.targetTss).toBe(Math.floor(original.sportLoads![i].targetTss! * 0.85));
		expect(load.scheduledTss).toBeLessThanOrEqual(load.targetTss!);
	}
});

it('withholds a hard run when a ride triggers a global guardrail but no compatible easy run fits', () => {
	const result = adapt(
		[{ ...recording, sport: 'ride', loadMethod: 'powerTSS', tss: 15 }],
		workouts.filter((workout) => workout.id !== 'easy-run')
	);
	expect(result.plan.weeks[1].sessions[0]).toMatchObject({
		sport: 'run',
		workoutId: 'hard-run',
		status: 'withheld'
	});
});

it('does not treat heart-rate load as pace load, or sum different methods into monotony', () => {
	const result = adapt(
		Array.from({ length: 14 }, (_, index) => ({
			...recording,
			id: `recording-${index}`,
			recordedAt: recording.recordedAt - index * 86_400_000,
			loadMethod: index % 2 ? 'rTSS' : 'hrTSS'
		}))
	);
	expect(result.plan.weeks[1].sessions[0].intensity).toBe('hard');
	expect(result.unavailableRules.map((item) => item.id)).toEqual(
		expect.arrayContaining([
			'guardrail-yesterday-hard-unavailable',
			'guardrail-weekly-load-spike-unavailable',
			'guardrail-training-monotony-unavailable'
		])
	);
	expect(result.plan.revision).toBe(1);
});
