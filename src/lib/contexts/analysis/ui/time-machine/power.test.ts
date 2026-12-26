// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { outputFor, type HoldCurve } from '../../domain/compare';
import {
	gapPath,
	labelAt,
	linePath,
	openingStop,
	powerScale,
	stopNear,
	stopsFor,
	type PowerScale
} from './power';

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

const both = () => powerScale([now, then], 'watts', 390, 520, 150, 1)!;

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
		const scale = both();
		for (const seconds of [5, 60, 1200, 14_400])
			expect(scale.secondsAt(scale.x(seconds))).toBeCloseTo(seconds, 6);
	});
	it('fits both lines between the words and the time axis, more output higher', () => {
		const scale = both();
		expect(scale.y(841)).toBeGreaterThan(150);
		expect(scale.y(outputFor(then, 14_400)!)).toBeLessThan(scale.foot);
		expect(scale.y(300)).toBeLessThan(scale.y(200));
		// A stronger other day makes room too.
		const stronger = then.map(({ seconds, output }) => ({ seconds, output: output * 1.4 }));
		const wide = powerScale([now, stronger], 'watts', 390, 520, 150, 1)!;
		expect(wide.y(stronger[0]!.output)).toBeGreaterThan(150);
	});
	it('needs a curve', () => {
		expect(powerScale([null, null], 'watts', 390, 520, 150, 1)).toBeNull();
	});
	it('gives one single output a place', () => {
		const flat = powerScale([[{ seconds: 300, output: 300 }]], 'watts', 390, 520, 150, 1)!;
		expect(Number.isFinite(flat.y(300))).toBe(true);
	});
	it('draws a line only where the curve knows an output', () => {
		const scale = powerScale([now, hour], 'watts', 390, 520, 150, 1)!;
		const start = (path: string) => Number(/^M([\d.]+)/.exec(path)![1]);
		expect(start(linePath(now, scale))).toBeCloseTo(scale.x(5), 0);
		expect(start(linePath(hour, scale))).toBeGreaterThanOrEqual(scale.x(3500));
		expect(start(gapPath(now, hour, scale))).toBeGreaterThanOrEqual(scale.x(3500));
		expect(linePath([{ seconds: 61, output: 300 }], scale)).toBe('');
	});
});

describe('the value labels', () => {
	const size = { width: 140, height: 32 };
	const picture = { width: 390, dot: 7 };
	/** The heights of both lines under a label. */
	const under = (scale: PowerScale, left: number) =>
		[0, 35, 70, 105, 140].flatMap((dx) => {
			const seconds = Math.min(14_400, Math.max(5, scale.secondsAt(left + dx)));
			return [now, then].map((curve) => scale.y(outputFor(curve, seconds)!));
		});
	it('stay inside the picture and off both lines, at every duration', () => {
		const scale = both();
		for (const seconds of stopsFor('watts')) {
			const x = scale.x(seconds);
			const over = labelAt('over', x, size, picture, [now, then], scale);
			const below = labelAt('under', x, size, picture, [now, then], scale);
			for (const { left } of [over, below]) {
				expect(left).toBeGreaterThanOrEqual(8);
				expect(left + size.width).toBeLessThanOrEqual(382);
			}
			expect(over.top).toBeGreaterThanOrEqual(150);
			expect(over.top + size.height).toBeLessThan(Math.min(...under(scale, over.left)));
			expect(below.top).toBeGreaterThan(Math.max(...under(scale, below.left)));
			expect(below.top + size.height).toBeLessThanOrEqual(scale.foot);
		}
	});
});
