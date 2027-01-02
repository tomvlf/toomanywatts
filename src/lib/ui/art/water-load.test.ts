// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isWaterGoal, waterDrawing, waterGoalSport, waterSport } from './water-load';

it('loads water drawings only for a water sport and recognizes their days and goals', async () => {
	expect(waterSport('swim')).toBe(true);
	expect(waterSport('ride')).toBe(false);
	expect(waterGoalSport('open3')).toBe('swim');
	expect(isWaterGoal('fondo')).toBe(false);
	expect(await waterDrawing('ride', 'goals')).toBeNull();
	expect(await waterDrawing('swim', 'goals')).toHaveProperty('open3');
});
