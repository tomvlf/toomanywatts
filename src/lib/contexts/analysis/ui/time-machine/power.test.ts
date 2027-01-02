// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { type HoldCurve, outputFor } from '../../domain/compare';
import { labelsAt, lineHeights, openingStop, powerScale, stopNear, stopsFor } from './power';

/** Today: a strong sprint and 255 W for an hour. */
const now: HoldCurve = [
	{ seconds: 5, output: 841 },
	{ seconds: 60, output: 472 },
	{ seconds: 300, output: 311 },
	{ seconds: 1200, output: 262 },
	{ seconds: 3600, output: 255 }
];
/** The other day: a little less everywhere. */
const then: HoldCurve = now.map(({ seconds, output }) => ({ seconds, output: output * 0.92 }));
/** Only a threshold: nothing is known under an hour. */
const hour: HoldCurve = [{ seconds: 3600, output: 250 }];

const room = { side: 30, top: 190, bottom: 400 };
const today = () => powerScale(now, 'watts', 390, room)!;

describe('the durations', () => {
	it('hold every duration the app measures', () => {
		const measured = [5, 15, 30, 60, 120, 300, 480, 600, 1200, 1800, 3600];
		expect(stopsFor('watts')).toEqual(expect.arrayContaining(measured));
		expect(stopsFor('pace')[0]).toBe(60);
	});
	it('are found from any time', () => {
		const stops = stopsFor('watts');
		expect([1, 1250, 99_999].map((seconds) => stops[stopNear(stops, seconds)])).toEqual([
			5, 1200, 14_400
		]);
	});
	it('open with 20 minutes, or the nearest one that is known', () => {
		const stops = stopsFor('watts');
		const sprint: HoldCurve = [now[0]!, now[1]!, now[2]!];
		expect([now, hour, sprint, null].map((curve) => stops[openingStop(stops, curve)])).toEqual([
			1200, 3600, 300, 1200
		]);
	});
});

describe('the picture', () => {
	it('turns a time into a position and back', () => {
		const scale = today();
		for (const seconds of [5, 60, 1200, 14_400])
			expect(scale.secondsAt(scale.x(seconds))).toBeCloseTo(seconds, 6);
		expect([scale.x(5), scale.x(14_400)]).toEqual([30, 360]);
	});
	it('fits the line of today in its room, more output higher', () => {
		const scale = today();
		expect(scale.y(841)).toBeCloseTo(190);
		expect(scale.y(outputFor(now, 14_400)!)).toBeCloseTo(400);
		expect(scale.y(300)).toBeLessThan(scale.y(200));
	});
	it('gives one single output a place in the middle', () => {
		const flat = powerScale([{ seconds: 14_400, output: 300 }], 'watts', 390, room)!;
		expect(flat.y(300)).toBe(295);
	});
});

describe('the hill', () => {
	const step = 2;
	it('has a height for every step, past the right edge, falling with the output', () => {
		const heights = lineHeights(now, today(), 390, step);
		expect(heights.length * step).toBeGreaterThanOrEqual(390);
		expect(heights.every(Number.isFinite)).toBe(true);
		const inside = heights.slice(30 / step, 360 / step);
		expect(inside.every((height, i) => !i || height >= inside[i - 1]! - 0.01)).toBe(true);
	});
	it('lies under the one of today for a weaker day', () => {
		const scale = today();
		const [high, low] = [now, then].map((curve) => lineHeights(curve, scale, 390, step));
		expect(high!.every((height, i) => height < low![i]!)).toBe(true);
	});
	it('goes on level where a curve knows nothing', () => {
		const heights = lineHeights(hour, today(), 390, step);
		expect(heights.every(Number.isFinite)).toBe(true);
	});
});

describe('the value labels', () => {
	const size = { width: 140, height: 44 };
	const picture = { width: 390, low: 130, foot: 470 };
	it('stay inside the picture, off the words, the times and each other', () => {
		const scale = today();
		for (const seconds of stopsFor('watts')) {
			const x = scale.x(seconds);
			const y = scale.y(outputFor(now, seconds)!);
			const below = scale.y(outputFor(then, seconds)!);
			const places = labelsAt({ x, y, high: 90 }, below, picture, size, size);
			for (const { left, top } of Object.values(places)) {
				expect(left).toBeGreaterThanOrEqual(8);
				expect(left + size.width).toBeLessThanOrEqual(382);
				expect(top).toBeGreaterThanOrEqual(picture.low);
				expect(top + size.height).toBeLessThanOrEqual(picture.foot);
			}
			expect(places.now.top + size.height).toBeLessThanOrEqual(places.then.top);
			expect(places.then.top).toBeGreaterThanOrEqual(below);
		}
	});
	it('put today beside you when there is no room above', () => {
		const high = labelsAt({ x: 60, y: 200, high: 90 }, 230, picture, size, size);
		expect(high.now.left).toBeGreaterThan(60);
		const right = labelsAt({ x: 340, y: 200, high: 90 }, 230, picture, size, size);
		expect(right.now.left + size.width).toBeLessThan(340);
		const low = labelsAt({ x: 195, y: 380, high: 90 }, 400, picture, size, size);
		expect(low.now.left + size.width / 2).toBeCloseTo(195);
	});
});
