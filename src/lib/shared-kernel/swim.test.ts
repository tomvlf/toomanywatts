// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { swimDistanceEfforts, swumTotals, type SwimLength } from './swim';

const length = (metres: number, seconds: number, rest = false): SwimLength => ({
	startedAt: null,
	endedAt: null,
	seconds,
	metres: rest ? 0 : metres,
	strokes: null,
	rest
});

describe('swimDistanceEfforts', () => {
	it('uses length averages, allows partial lengths and never crosses rest', () => {
		const efforts = swimDistanceEfforts(
			{ lengths: [length(100, 50), length(100, 50), length(0, 30, true), length(100, 100)] },
			[100, 200, 400]
		);
		expect(efforts).toEqual([
			{ metres: 100, seconds: 50 },
			{ metres: 200, seconds: 100 }
		]);
	});

	it('finds an effort ending inside a slower length', () => {
		expect(swimDistanceEfforts({ lengths: [length(100, 10), length(100, 100)] }, [150])).toEqual([
			{ metres: 150, seconds: 60 }
		]);
	});

	it('does not invent an effort when a length is missing a measurement', () => {
		expect(
			swimDistanceEfforts(
				{ lengths: [{ ...length(100, 50), metres: null }, length(100, 50)] },
				[100]
			)
		).toEqual([]);
	});
});

it('adds up what was swum without the rests, and nothing when a length is unmeasured', () => {
	expect(swumTotals([length(25, 30), length(0, 20, true), length(25, 35)])).toEqual({
		metres: 50,
		seconds: 65
	});
	expect(swumTotals([length(25, 30), { ...length(25, 30), seconds: null }])).toBeNull();
	expect(swumTotals([length(0, 20, true)])).toBeNull();
});
