// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, type Result } from '$lib/shared-kernel/types';
import { MemoryPlanRepository, memoryWorkoutCatalog } from '../../domain/memory';
import type { GeneratePlanInput, Plan } from '../../domain/model';
import { GeneratePlan } from './GeneratePlan';

const input: GeneratePlanInput = {
	id: 'plan',
	startDate: '2026-01-01',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'A' },
	availability: [
		{ weekday: 2, minutes: 60 },
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 60 }
	],
	weeklyMinutes: 240,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: {
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	}
};
const catalog = memoryWorkoutCatalog([
	{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: null }
]);
const clock = fixedClock(Date.parse('2026-01-01T10:00:00Z'));

it('atomically saves the generated plan and complete explanation, then publishes on a real bus', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	let persistedAtEvent: Promise<Result<Plan | null>> | undefined;
	bus.on('PlanGenerated', (event) => {
		emitted(event);
		persistedAtEvent = repo.get(event.id);
	});
	const result = await GeneratePlan(repo, catalog, clock, bus)(input);
	expect(result.ok).toBe(true);
	expect(await persistedAtEvent).toEqual(result);
	expect(emitted).toHaveBeenCalledExactlyOnceWith({
		id: 'plan',
		revision: 1,
		auditId: 'plan:generated:1'
	});
	const entries = await repo.listAudit('plan');
	if (!entries.ok) throw Error(entries.error);
	expect(entries.value).toHaveLength(1);
	expect(entries.value[0].explanation).toContain('missing-evidence');
	expect(entries.value[0].explanation).toContain('not medical advice');
	expect(entries.value[0].explanation).toContain('whole-workout-fit');
	expect(entries.value[0].appliedRules.every((rule) => rule.explanation.length > 0)).toBe(true);
});

it('records the AI source and the request reason on the audit entry', async () => {
	const repo = new MemoryPlanRepository();
	const result = await GeneratePlan(
		repo,
		catalog,
		clock,
		new EventBus()
	)({
		...input,
		id: 'plan-ai',
		reason: 'The athlete asked for a plan.',
		source: { kind: 'ai', model: 'mistral-large-latest', toolCallId: 'call-1' }
	});
	expect(result.ok).toBe(true);
	const entries = await repo.listAudit('plan-ai');
	if (!entries.ok) throw Error(entries.error);
	const audit = entries.value[0];
	if (audit.kind !== 'plan-generated') throw Error('expected a plan-generated audit entry');
	expect(audit.source).toEqual({ kind: 'ai', model: 'mistral-large-latest', toolCallId: 'call-1' });
	expect(audit.explanation).toContain('Reason: The athlete asked for a plan.');
});

it('same inputs and injected clock produce the same saved plan and audit', async () => {
	const first = new MemoryPlanRepository();
	const second = new MemoryPlanRepository();
	expect(await GeneratePlan(first, catalog, clock, new EventBus())(input)).toEqual(
		await GeneratePlan(second, catalog, clock, new EventBus())(input)
	);
	expect(await first.listAudit('plan')).toEqual(await second.listAudit('plan'));
});

it('rejects duplicate IDs without overwriting a plan, adding an audit or emitting again', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanGenerated', emitted);
	const generate = GeneratePlan(repo, catalog, clock, bus);
	const first = await generate(input);
	expect((await generate(input)).ok).toBe(false);
	expect(await repo.get(input.id)).toEqual(first);
	expect(emitted).toHaveBeenCalledTimes(1);
	const audit = await repo.listAudit(input.id);
	expect(audit.ok && audit.value.length).toBe(1);
});

it.each(['read', 'catalog', 'save'] as const)(
	'surfaces %s failure and emits no false success',
	async (failure) => {
		const repo = new MemoryPlanRepository();
		if (failure === 'read') vi.spyOn(repo, 'get').mockResolvedValue(err('blocked'));
		if (failure === 'save') vi.spyOn(repo, 'saveGenerated').mockResolvedValue(err('quota'));
		const bus = new EventBus();
		const emitted = vi.fn();
		bus.on('PlanGenerated', emitted);
		const result = await GeneratePlan(
			repo,
			failure === 'catalog' ? { list: async () => err('unavailable') } : catalog,
			clock,
			bus
		)(input);
		expect(result).toEqual({
			ok: false,
			error: expect.stringContaining(
				failure === 'save' ? 'quota' : failure === 'read' ? 'blocked' : 'unavailable'
			)
		});
		expect(emitted).not.toHaveBeenCalled();
		expect(await repo.listAudit(input.id)).toEqual({ ok: true, value: [] });
	}
);

it('validation failure leaves both storage and bus untouched', async () => {
	const repo = new MemoryPlanRepository();
	const save = vi.spyOn(repo, 'saveGenerated');
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanGenerated', emitted);
	const result = await GeneratePlan(
		repo,
		catalog,
		clock,
		bus
	)({ ...input, goal: { ...input.goal, date: '2026-02-30' } });
	expect(result.ok).toBe(false);
	expect(save).not.toHaveBeenCalled();
	expect(emitted).not.toHaveBeenCalled();
});

it('memory persistence isolates returned plans and rejects competing creates atomically', async () => {
	const repo = new MemoryPlanRepository();
	const generate = GeneratePlan(repo, catalog, clock, new EventBus());
	const results = await Promise.all([generate(input), generate(input)]);
	expect(results.filter((result) => result.ok)).toHaveLength(1);
	const audit = await repo.listAudit(input.id);
	expect(audit.ok && audit.value.length).toBe(1);
	const first = await repo.get(input.id);
	if (!first.ok || !first.value) throw Error('Expected saved plan');
	Reflect.set(first.value.goal, 'name', 'Changed');
	const persisted = await repo.get(input.id);
	expect(persisted.ok && persisted.value?.goal.name).toBe(input.goal.name);
});
