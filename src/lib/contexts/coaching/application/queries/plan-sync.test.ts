// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryPlanRepository } from '../../domain/memory';
import type { Plan, PlanWeek, PlannedSession } from '../../domain/model';
import { readPlanForSync } from './plan-sync';

const session = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
	({
		id,
		date,
		status: 'planned',
		phase: 'base',
		workoutId: `w-${id}`,
		minutes: 60,
		intensity: 'easy',
		estimatedTss: 40,
		appliedRules: [],
		...extra
	}) as PlannedSession;

const week = (id: string, sessions: PlannedSession[]): PlanWeek => ({
	id,
	startDate: '2026-12-14',
	endDate: '2026-12-20',
	phase: 'base',
	targetMinutes: 180,
	scheduledMinutes: 180,
	targetTss: null,
	scheduledTss: null,
	rampRate: 0,
	sessions,
	appliedRules: []
});

const plan = (id: string, generatedAt: number, weeks: Plan['weeks']): Plan =>
	({
		id,
		goal: { id: 'goal', name: 'Spring classic', date: '2026-12-20', priority: 'A' },
		startDate: '2026-12-14',
		generatedAt,
		revision: 1,
		phase: 'base',
		periodization: 'linear',
		availability: [],
		polarizationTargets: null,
		evidence: {
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		},
		confidence: 'low',
		weeks,
		workoutIds: [],
		appliedRules: []
	}) as Plan;

async function repoWith(...plans: Plan[]) {
	const repo = new MemoryPlanRepository();
	for (const saved of plans)
		await repo.saveGenerated(saved, {
			id: `audit-${saved.id}`,
			planId: saved.id,
			at: saved.generatedAt,
			kind: 'plan-generated',
			explanation: 'Plan generated.',
			confidence: 'low',
			appliedRules: []
		});
	return repo;
}

it('answers null when no plan exists', async () => {
	expect(await readPlanForSync(await repoWith())()).toEqual(ok(null));
});

it('projects the newest plan when several exist', async () => {
	const repo = await repoWith(
		plan('plan-old', 1, [week('week-old', [session('old', '2026-12-15')])]),
		plan('plan-new', 2, [week('week-new', [session('new', '2026-12-16')])])
	);
	const result = await readPlanForSync(repo)();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.id).toBe('plan-new');
	expect(result.value?.sessions.map((entry) => entry.id)).toEqual(['new']);
});

it('carries the plan fields into the DTO', async () => {
	const repo = await repoWith(plan('plan-1', 123, [week('week-1', [])]));
	expect(await readPlanForSync(repo)()).toEqual(
		ok({
			id: 'plan-1',
			revision: 1,
			goal: { id: 'goal', name: 'Spring classic', date: '2026-12-20', priority: 'A' },
			startDate: '2026-12-14',
			phase: 'base',
			periodization: 'linear',
			generatedAt: 123,
			sessions: []
		})
	);
});

it('flattens every week into one list ordered by date, then by session ID', async () => {
	const repo = await repoWith(
		plan('plan-1', 1, [
			week('week-1', [session('b', '2026-12-16'), session('a', '2026-12-15')]),
			week('week-2', [session('d', '2026-12-18'), session('c', '2026-12-15')])
		])
	);
	const result = await readPlanForSync(repo)();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.sessions.map((entry) => `${entry.date}:${entry.id}`)).toEqual([
		'2026-12-15:a',
		'2026-12-15:c',
		'2026-12-16:b',
		'2026-12-18:d'
	]);
});

it('defaults an absent sport to ride and never fills a null load', async () => {
	const repo = await repoWith(
		plan('plan-1', 1, [
			week('week-1', [
				session('legacy', '2026-12-15'),
				session('run', '2026-12-16', { sport: 'run', estimatedTss: null })
			])
		])
	);
	const result = await readPlanForSync(repo)();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.sessions).toEqual([
		{
			id: 'legacy',
			date: '2026-12-15',
			workoutId: 'w-legacy',
			sport: 'ride',
			minutes: 60,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 40,
			status: 'planned'
		},
		{
			id: 'run',
			date: '2026-12-16',
			workoutId: 'w-run',
			sport: 'run',
			minutes: 60,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: null,
			status: 'planned'
		}
	]);
});

it('carries every session status through, the integrations side filters', async () => {
	const repo = await repoWith(
		plan('plan-1', 1, [
			week('week-1', [
				session('planned', '2026-12-15', { status: 'planned' }),
				session('done', '2026-12-16', { status: 'completed' }),
				session('missed', '2026-12-17', { status: 'missed' }),
				session('held', '2026-12-18', { status: 'withheld' })
			])
		])
	);
	const result = await readPlanForSync(repo)();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.sessions.map((entry) => entry.status)).toEqual([
		'planned',
		'completed',
		'missed',
		'withheld'
	]);
});

it('passes on a repository read failure', async () => {
	const repo = await repoWith();
	repo.getLatest = async () => err('storage unreadable');
	expect(await readPlanForSync(repo)()).toEqual(
		err('Cannot load the latest coaching plan: storage unreadable')
	);
});
