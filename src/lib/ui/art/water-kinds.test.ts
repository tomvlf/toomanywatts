// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isWaterGoal, waterGoalSport } from './water-kinds';

it('knows which goals are on the water, and in which sport', () => {
	expect(waterGoalSport('open3')).toBe('swim');
	expect(waterGoalSport('rowhalf')).toBe('row');
	expect(waterGoalSport('marathon')).toBeNull();
	expect(isWaterGoal('head')).toBe(true);
	expect(isWaterGoal('fondo')).toBe(false);
});
