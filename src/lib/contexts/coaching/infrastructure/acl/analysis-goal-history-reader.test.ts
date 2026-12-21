// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { ReadGoalHistory, GoalHistoryDto } from '$lib/contexts/analysis/application/queries/goal-history';
import { analysisGoalHistoryReader } from './analysis-goal-history-reader';

describe('analysisGoalHistoryReader', () => {
	it('maps Analysis DTOs to the Coaching port contract', async () => {
		const dtos: readonly GoalHistoryDto[] = [
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				activeWeeks: 6,
				weeklyMinutes: 200,
				weeklyTss: 120,
				longestSessionMinutes: 180,
				goalSpecificMinutes: null,
				elevationM: 500,
				intensityMinutes: 30
			}
		];
		const readHistory: ReadGoalHistory = async () => ok(dtos);
		const reader = analysisGoalHistoryReader(readHistory);
		const result = await reader.get('Europe/Amsterdam', '2026-12-21');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value).toHaveLength(1);
		expect(result.value[0]!.sport).toBe('ride');
		expect(result.value[0]!.weeklyMinutes).toBe(200);
		expect(result.value[0]!.activeWeeks).toBe(6);
	});

	it('passes through the timezone and assessment day', async () => {
		let capturedZone = '';
		let capturedDay = '';
		const readHistory: ReadGoalHistory = async (timeZone, asOfDay) => {
			capturedZone = timeZone;
			capturedDay = asOfDay;
			return ok([]);
		};
		const reader = analysisGoalHistoryReader(readHistory);
		await reader.get('America/New_York', '2026-06-15');
		expect(capturedZone).toBe('America/New_York');
		expect(capturedDay).toBe('2026-06-15');
	});

	it('wraps Analysis errors with context', async () => {
		const readHistory: ReadGoalHistory = async () => err('storage failure');
		const reader = analysisGoalHistoryReader(readHistory);
		const result = await reader.get('UTC', '2026-12-21');
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error).toContain('Analysis could not read goal history');
		expect(result.error).toContain('storage failure');
	});

	it('returns empty array when Analysis has no history', async () => {
		const readHistory: ReadGoalHistory = async () => ok([]);
		const reader = analysisGoalHistoryReader(readHistory);
		const result = await reader.get('UTC', '2026-12-21');
		expect(result).toEqual(ok([]));
	});
});
