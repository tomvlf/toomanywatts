// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isWaterGoal, waterDrawing, waterGoalSport, waterKind, waterSport } from './water-load';

it('loads water drawings only for a water sport and recognizes their days and goals', async () => {
	expect(waterSport('swim')).toBe(true);
	expect(waterSport('ride')).toBe(false);
	expect(waterKind('swimhard')).toBe('swim');
	expect(waterKind('hard')).toBeNull();
	expect(waterGoalSport('open3')).toBe('swim');
	expect(isWaterGoal('fondo')).toBe(false);
	expect(await waterDrawing('ride', 'home')).toBeNull();
	const home = await waterDrawing('swim', 'home');
	expect(home?.isWater('swimhard')).toBe(true);
	expect(home?.isWater('hard')).toBe(false);
	expect(home?.tile('swim', [[100, 0.8]], 48, 44)).toContain('<rect');
});
