// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	placeLengths,
	swimDistanceEfforts,
	swimRepeats,
	swumTotals,
	type SwimLength
} from './swim';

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

it('puts lengths on the clock one after the other, without one whose time is unknown', () => {
	const at = (second: number, seconds: number): SwimLength => ({
		...length(25, seconds),
		startedAt: 1000 + second * 1000
	});
	const placed = placeLengths(
		[at(0, 30.4), at(30, 30), { ...length(25, 1), seconds: null }, length(25, 20), at(100, 25)],
		1000
	);
	expect(placed.map(({ from, to }) => [from, to])).toEqual([
		[0, 30],
		[30, 60],
		[60, 80],
		[100, 125]
	]);
});

describe('swimRepeats', () => {
	it('joins the lengths between two rests and adds up the rest', () => {
		expect(
			swimRepeats(
				[
					length(0, 5, true),
					length(25, 30),
					length(25, 32),
					length(0, 15, true),
					length(0, 5, true),
					length(25, 29),
					length(0, 60, true)
				],
				0
			)
		).toEqual([
			{ from: 5, to: 67, seconds: 62, metres: 50, rest: 20 },
			{ from: 87, to: 116, seconds: 29, metres: 25, rest: null }
		]);
	});

	it('knows no distance when one length has none', () => {
		const unknown = { ...length(25, 30), metres: null };
		expect(swimRepeats([unknown, length(25, 30)], 0)[0].metres).toBeNull();
		expect(swimRepeats([length(25, 30), unknown], 0)[0].metres).toBeNull();
	});
});
