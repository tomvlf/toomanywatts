// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { memoryWorkoutCatalog } from '../../domain/memory';
import type { GeneratePlanInput } from '../../domain/model';
import type { WorkoutCatalog } from '../../domain/ports';
import { buildSeasonPlan } from '../../domain/services/season-planner';
import { PreviewPlan } from './PreviewPlan';

const input: GeneratePlanInput = {
	id: 'preview',
	startDate: '2026-01-01',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'B' },
	availability: [
		{ weekday: 2, minutes: 60 },
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 90 }
	],
	weeklyMinutes: 240,
	volumeTier: 'medium',
	periodization: 'block',
	evidence: {
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	}
};
const workouts = [
	{ id: 'easy-30', minutes: 30, intensity: 'easy' as const, estimatedTss: null },
	{ id: 'easy-45', minutes: 45, intensity: 'easy' as const, estimatedTss: null }
];
const clock = fixedClock(Date.parse('2026-01-01T10:00:00Z'));

it('previews exactly the weeks generation would plan, from the same planner', async () => {
	const preview = await PreviewPlan(memoryWorkoutCatalog(workouts), clock)(input);
	const plan = buildSeasonPlan(input, workouts, clock.now());
	if (!preview.ok || !plan.ok) throw Error('expected a preview and a plan');
	expect(
		preview.value.weeks.map((week) => [week.phase, week.targetMinutes, week.scheduledMinutes])
	).toEqual(
		plan.value.weeks.map((week) => [week.phase, week.targetMinutes, week.scheduledMinutes])
	);
	expect(preview.value.weeks[0]).toMatchObject({ number: 1, startDate: '2026-01-01', days: 7 });
	// 59 days: eight whole weeks and a three-day final week.
	expect(preview.value.weeks.at(-1)).toMatchObject({ number: 9, days: 3, phase: 'taper' });
	expect(preview.value.totalMinutes).toBe(
		plan.value.weeks.reduce((sum, week) => sum + week.scheduledMinutes, 0)
	);
});

it('states the ceiling, the tier gap and the missing evidence in the planner’s words', async () => {
	const preview = await PreviewPlan(memoryWorkoutCatalog(workouts), clock)(input);
	if (!preview.ok) throw Error(preview.error);
	expect(preview.value).toMatchObject({
		ceilingMinutes: 210,
		tier: { name: 'medium', min: 420, max: 600 },
		belowTier: true,
		confidence: 'low',
		rampPercent: 2.5,
		taperDays: 7,
		hardSessions: 0
	});
	expect(preview.value.notes.map((note) => note.id)).toEqual([
		'volume-feasibility',
		'missing-evidence'
	]);
	expect(preview.value.peak?.minutes).toBe(
		Math.max(...preview.value.weeks.map((week) => week.scheduledMinutes))
	);
});

it('states the marked longest day among the notes, only when there is one', async () => {
	const marked: GeneratePlanInput = {
		...input,
		availability: input.availability.map((day) => ({
			...day,
			...(day.weekday === 6 && { longest: true })
		}))
	};
	const preview = await PreviewPlan(memoryWorkoutCatalog(workouts), clock)(marked);
	if (!preview.ok) throw Error(preview.error);
	expect(preview.value.notes.map((note) => note.id)).toContain('longest-day');
	const plain = await PreviewPlan(memoryWorkoutCatalog(workouts), clock)(input);
	if (!plain.ok) throw Error(plain.error);
	expect(plain.value.notes.map((note) => note.id)).not.toContain('longest-day');
});

it('counts hard sessions and their minutes once history supports them', async () => {
	const supported: GeneratePlanInput = {
		...input,
		weeklyMinutes: 600,
		availability: [
			{ weekday: 2, minutes: 90 },
			{ weekday: 4, minutes: 90 },
			{ weekday: 6, minutes: 120 }
		],
		evidence: {
			asOf: '2026-01-01',
			sufficiency: 'supported',
			ftpWatts: 250,
			recentWeeklyMinutes: 240,
			recentWeeklyTss: 180,
			longestSessionMinutes: 120
		}
	};
	// A known load budget needs load estimates on every workout, easy ones included.
	const catalog = [
		{ id: 'easy-30', minutes: 30, intensity: 'easy' as const, estimatedTss: 20 },
		{ id: 'easy-45', minutes: 45, intensity: 'easy' as const, estimatedTss: 30 },
		{ id: 'threshold-30', minutes: 30, intensity: 'hard' as const, estimatedTss: 35 }
	];
	const preview = await PreviewPlan(memoryWorkoutCatalog(catalog), clock)(supported);
	if (!preview.ok) throw Error(preview.error);
	const hardWeeks = preview.value.weeks.filter((week) => week.hardSessions > 0);
	expect(hardWeeks.length).toBeGreaterThan(0);
	expect(hardWeeks.every((week) => week.hardMinutes === week.hardSessions * 30)).toBe(true);
	expect(hardWeeks.every((week) => week.phase !== 'recovery')).toBe(true);
	expect(preview.value.hardSessions).toBe(
		preview.value.weeks.reduce((sum, week) => sum + week.hardSessions, 0)
	);
	expect(preview.value.confidence).toBe('medium');
});

it('counts the available days a whole workout could not fill', async () => {
	const long = [{ id: 'long', minutes: 50, intensity: 'easy' as const, estimatedTss: null }];
	const preview = await PreviewPlan(
		memoryWorkoutCatalog(long),
		clock
	)({
		...input,
		availability: [
			{ weekday: 2, minutes: 60 },
			{ weekday: 4, minutes: 20 }
		]
	});
	if (!preview.ok) throw Error(preview.error);
	expect(preview.value.weeks.every((week) => week.emptyDays >= 1)).toBe(true);
});

it('returns planner and catalog failures unchanged and never plans without a catalog', async () => {
	const early = await PreviewPlan(
		memoryWorkoutCatalog(workouts),
		clock
	)({
		...input,
		startDate: '2025-12-31'
	});
	expect(early).toEqual(err('A new plan cannot start before the clock date (UTC).'));
	const planner = vi.fn();
	const broken: WorkoutCatalog = { list: async () => err('blocked') };
	expect(await PreviewPlan(broken, clock, undefined, planner)(input)).toEqual(
		err('Cannot load workout references: blocked')
	);
	expect(planner).not.toHaveBeenCalled();
});

it('runs the injected planner with the catalog snapshot and one clock reading', async () => {
	const planner = vi.fn(buildSeasonPlan);
	await PreviewPlan(memoryWorkoutCatalog(workouts), clock, undefined, planner)(input);
	expect(planner).toHaveBeenCalledExactlyOnceWith(input, workouts, clock.now(), undefined);
});
