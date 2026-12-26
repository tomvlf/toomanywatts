// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { HoldCurve } from '../../domain/compare';
import { effortBand, hillPath, hillScale } from './hills';
import type { EffortScale } from '../../application/queries/time-machine';
import type { TrainingZone } from '../../application/dto';

/** A curve: 400 W for a minute, 250 W for an hour, carried on to four hours. */
const curve: HoldCurve = [
	{ seconds: 60, output: 400 },
	{ seconds: 3600, output: 250 }
];

const close = (a: number, b: number) =>
	expect(Math.abs(a - b)).toBeLessThan(1e-9 * Math.max(1, Math.abs(b)));

it('turns the pointer’s height into an output and back without moving the line', () => {
	const scale = hillScale(curve, 'watts', 390, 600, 100, 1)!;
	for (const height of [scale.low, 200, 350, scale.foot]) {
		close(scale.y(scale.outputAt(height)), height);
	}
});

it('turns time into a position and back', () => {
	const scale = hillScale(curve, 'watts', 390, 600, 100, 1)!;
	for (const seconds of [5, 60, 600, 3600, 14400]) close(scale.secondsAt(scale.x(seconds)), seconds);
});

it('turns the effort into a share and back', () => {
	const scale = hillScale(curve, 'watts', 390, 600, 100, 1)!;
	for (const share of [0, 0.25, 0.5, 0.75, 1])
		close(scale.shareAt(scale.effortAt(share)), share);
});

it('puts the effort under the finger: pointer, share, effort, line cancel out', () => {
	const scale = hillScale(curve, 'watts', 390, 600, 100, 1)!;
	const height = 320;
	const output = scale.outputAt(height);
	const effort = scale.effortAt(scale.shareAt(output));
	close(effort, output);
	close(scale.y(effort), height);
});

it('is null without a curve', () => {
	expect(hillScale([], 'watts', 390, 600, 100, 1)).toBeNull();
});

it('draws a hill only where the curve knows an output', () => {
	const scale = hillScale(curve, 'watts', 390, 600, 100, 1)!;
	const path = hillPath(curve, scale);
	expect(path).toMatch(/^M[\d.]+ [\d.]+L/);
	expect(path.endsWith(`V${scale.foot}z`)).toBe(true);
	// A curve that starts after the shortest effort leaves the hill short of the left edge.
	const late: HoldCurve = [
		{ seconds: 300, output: 300 },
		{ seconds: 3600, output: 250 }
	];
	const lateScale = hillScale(late, 'watts', 390, 600, 100, 1)!;
	const latePath = hillPath(late, lateScale);
	const firstX = Number(/^M([\d.]+)/.exec(latePath)![1]);
	expect(firstX).toBeGreaterThan(0);
});

it('names the effort’s zone from today’s zones', () => {
	const zones = Array.from({ length: 7 }, (_, index): TrainingZone => ({
		id: String(index + 1),
		name: `Zone ${index + 1}`,
		low: index === 0 ? null : (index + 1) * 100,
		high: index === 6 ? null : (index + 2) * 100 - 1
	}));
	const scale: EffortScale = { zones, edges: [50, ...zones.slice(1).map((z) => z.low!), 800] };
	expect(effortBand(scale, 60)).toBe(0);
	expect(effortBand(scale, 250)).toBe(1);
	expect(effortBand(scale, 400)).toBe(3);
	expect(effortBand(scale, 900)).toBe(6);
});
