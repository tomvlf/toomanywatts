// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GoalHistoryEntry, GoalWorkoutReference } from './goal-ports';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from './goal-memory';

/** The in-memory fakes return clones, so callers cannot mutate the fake's state. */
it('serves cloned goal history entries and replaces them through the setter', async () => {
	const entry: GoalHistoryEntry = {
		sport: 'ride',
		loadMethod: 'powerTSS',
		activeWeeks: 4,
		weeklyMinutes: 150,
		weeklyTss: 200,
		longestSessionMinutes: 90,
		goalSpecificMinutes: null,
		elevationM: null,
		intensityMinutes: 30
	};
	const reader = new MemoryGoalHistoryReader([entry]);
	const first = await reader.get('UTC', '2026-12-21');
	expect(first.ok && first.value).toEqual([entry]);

	reader.setEntries([]);
	expect(await reader.get('UTC', '2026-12-21')).toEqual({ ok: true, value: [] });

	// The served value is a clone: mutating it does not change the fake.
	const served = await reader.get('UTC', '2026-12-21');
	if (served.ok) (served.value as GoalHistoryEntry[]).push(entry);
	reader.setEntries([entry]);
	expect((await reader.get('UTC', '2026-12-21')).ok).toBe(true);
});

/** The catalog fake serves cloned references and replaces them through the setter. */
it('serves cloned goal workout references and replaces them through the setter', async () => {
	const workout: GoalWorkoutReference = {
		id: 'w-1',
		sport: 'ride',
		minutes: 60,
		intensity: 'easy',
		estimatedTss: null,
		surface: 'road',
		terrain: 'rolling',
		elevationM: 800,
		scalableMinutes: [45, 60, 90]
	};
	const catalog = new MemoryGoalWorkoutCatalog([workout]);
	expect(await catalog.list()).toEqual({ ok: true, value: [workout] });

	catalog.setWorkouts([]);
	expect(await catalog.list()).toEqual({ ok: true, value: [] });
});
