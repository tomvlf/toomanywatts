// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { CSS_ESTIMATE_SPAN_DAYS, estimateCss, type SwimEffortCurve } from './css-estimate';

const now = Date.UTC(2027, 0, 31);
const day = 86_400_000;
const swim = (id: string, at: number, efforts: readonly [number, number][]): SwimEffortCurve => ({
	recordingId: id,
	at,
	distanceEfforts: efforts.map(([metres, seconds]) => ({ metres, seconds }))
});

describe('estimateCss', () => {
	it('uses the slowest 200/400 and longer-effort estimate, rounded up', () => {
		const result = estimateCss(
			[
				swim('short', now - 20 * day, [
					[200, 240],
					[400, 520]
				]),
				swim('long', now - 10 * day, [
					[800, 1120],
					[1500, 2100]
				])
			],
			now
		);
		expect(result).toMatchObject({
			ok: true,
			value: {
				source: 'css',
				cssSecondsPer100m: 150,
				paceSeconds: 1500,
				effectiveFrom: now - 10 * day,
				basis: [
					{ recordingId: 'short', metres: 400, seconds: 520 },
					{ recordingId: 'long', metres: 800, seconds: 1120 }
				]
			}
		});
	});

	it('selects the best efforts inside 90 days and rounds to a slower second', () => {
		const result = estimateCss(
			[
				swim('old', now - (CSS_ESTIMATE_SPAN_DAYS + 1) * day, [
					[200, 100],
					[400, 200]
				]),
				swim('slow', now - 2 * day, [
					[200, 220],
					[400, 460]
				]),
				swim('best', now - 1 * day, [
					[200, 200],
					[400, 441]
				])
			],
			now
		);
		expect(result).toMatchObject({
			ok: true,
			value: { cssSecondsPer100m: 121, paceSeconds: 1210 }
		});
	});

	it('is not made slower by an easy long swim', () => {
		const hard = swim('hard', now - 20 * day, [
			[200, 240],
			[400, 520]
		]);
		const easy = swim('easy', now - 10 * day, [
			[800, 1400],
			[1500, 2700]
		]);
		expect(estimateCss([hard, easy], now)).toEqual(estimateCss([hard], now));
	});

	it('gives no CSS from swims at one even pace, or with an easy 400 m', () => {
		for (const middle of [480, 640])
			expect(
				estimateCss(
					[
						swim('training', now, [
							[200, 240],
							[400, middle]
						])
					],
					now
				)
			).toMatchObject({ ok: false });
	});

	it('refuses missing, future or implausible efforts', () => {
		expect(estimateCss([swim('one', now, [[200, 200]])], now).ok).toBe(false);
		expect(
			estimateCss(
				[
					swim('future', now + day, [
						[200, 200],
						[400, 440]
					])
				],
				now
			).ok
		).toBe(false);
		expect(
			estimateCss(
				[
					swim('fast', now, [
						[200, 20],
						[400, 40]
					])
				],
				now
			).ok
		).toBe(false);
	});
});
