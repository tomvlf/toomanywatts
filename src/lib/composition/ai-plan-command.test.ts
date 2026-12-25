// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { ok } from '../shared-kernel/types';
import type { CreatePlanCommand } from '../contexts/ai-chat/domain/model';
import type { GeneratePlanInput } from '../contexts/coaching/domain/model';
import { createPlanFromAi } from './ai-plan-command';
import type { GoalPlanFormInput } from '../contexts/coaching/application/dto';

const legacyCommand: CreatePlanCommand = {
	planningMode: 'legacy',
	goal: { name: 'Gran fondo', date: '2026-09-01', priority: 'B' },
	startDate: '2026-06-01',
	availability: [{ weekday: 2, minutes: 90, sport: 'Ride' }],
	periodization: 'linear',
	reason: 'The athlete asked for a plan.'
};

const goalCommand: CreatePlanCommand = {
	planningMode: 'goal-directed',
	goal: { name: 'Gran fondo', date: '2026-09-01', priority: 'B' },
	templateId: 'gran-fondo',
	startDate: '2026-06-01',
	timeZone: 'Europe/Paris',
	availability: [{ weekday: 2, sport: 'Ride' }, { weekday: 4 }],
	reason: 'The athlete asked for a goal-based plan.'
};

function deps() {
	const generatePlan = vi.fn((input: GeneratePlanInput) => Promise.resolve(ok(input.id)));
	const createGoalPlan = vi.fn((_input: GoalPlanFormInput) => Promise.resolve(ok('goal-plan-id')));
	return { generatePlan, createGoalPlan };
}

describe('createPlanFromAi', () => {
	it('maps a legacy command to legacy generation with the AI audit source', async () => {
		const { generatePlan, createGoalPlan } = deps();
		const result = await createPlanFromAi(legacyCommand, 'call-1', 'mistral-small-latest', {
			generatePlan,
			createGoalPlan
		});
		expect(result.ok).toBe(true);
		expect(createGoalPlan).not.toHaveBeenCalled();
		expect(generatePlan).toHaveBeenCalledOnce();
		const input = generatePlan.mock.calls[0]![0];
		expect(input.id).toBe('ai-plan-call-1');
		expect(input.source).toEqual({
			kind: 'ai',
			model: 'mistral-small-latest',
			toolCallId: 'call-1'
		});
		expect(input.availability).toEqual([{ weekday: 2, minutes: 90, sport: 'ride' }]);
		expect(input.periodization).toBe('linear');
	});

	it('maps a goal-directed command to goal creation with the template sport', async () => {
		const { generatePlan, createGoalPlan } = deps();
		const result = await createPlanFromAi(goalCommand, 'call-2', 'mistral-small-latest', {
			generatePlan,
			createGoalPlan
		});
		expect(result.ok).toBe(true);
		expect(generatePlan).not.toHaveBeenCalled();
		expect(createGoalPlan).toHaveBeenCalledOnce();
		const input = createGoalPlan.mock.calls[0]![0];
		expect(input.goalName).toBe('Gran fondo');
		expect(input.templateId).toBe('gran-fondo');
		// The goal's sport always comes from the chosen template, never the call.
		expect(input.goal.sport).toBe('ride');
		expect(input.goalDate).toBe('2026-09-01');
		expect(input.timeZone).toBe('Europe/Paris');
		expect(input.days).toEqual([{ weekday: 2, sport: 'ride' }, { weekday: 4 }]);
		expect(input.source).toEqual({
			kind: 'ai',
			model: 'mistral-small-latest',
			toolCallId: 'call-2'
		});
	});

	it('fails an unknown template with goal-template-unavailable and writes nothing', async () => {
		const { generatePlan, createGoalPlan } = deps();
		const result = await createPlanFromAi(
			{ ...goalCommand, templateId: 'not-a-template' },
			'call-3',
			'mistral-small-latest',
			{ generatePlan, createGoalPlan }
		);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('goal-template-unavailable');
		expect(generatePlan).not.toHaveBeenCalled();
		expect(createGoalPlan).not.toHaveBeenCalled();
	});
});
