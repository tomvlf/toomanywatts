// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { outlineBlocks, outlineOfSteps } from './outline';

describe('outlineBlocks', () => {
	it('places ramps, steady steps and repeated sets one after the other', () => {
		const blocks = outlineBlocks('540@50~75 2(720@90 180@55)', 'ride');
		expect(blocks.map(({ start, seconds, from, to }) => [start, seconds, from, to])).toEqual([
			[0, 540, 50, 75],
			[540, 720, 90, 90],
			[1260, 180, 55, 55],
			[1440, 720, 90, 90],
			[2160, 180, 55, 55]
		]);
	});

	it('gives a ramp the zone of its harder end, whichever way it runs', () => {
		const [up, down, steady] = outlineBlocks('60@50~95 60@95~50 60@95', 'ride');
		expect(up!.zone).toBe(steady!.zone);
		expect(down!.zone).toBe(steady!.zone);
	});

	it('gives a row and a swim no zone, because nobody set zones for them', () => {
		for (const sport of ['row', 'swim'])
			expect(outlineBlocks('60@50~95 600@100', sport).map(({ zone }) => zone)).toEqual([
				null,
				null
			]);
	});

	it('unfolds sets inside sets', () => {
		const blocks = outlineBlocks('2(2(10@120 20@50) 60@55)', 'run');
		expect(blocks).toHaveLength(10);
		expect(blocks.at(-1)).toMatchObject({ start: 180, seconds: 60 });
	});

	it.each([
		'',
		'  ',
		'warm up',
		'0@50',
		'60@1.2.3',
		'60@50~1.2.3',
		'2(60@50',
		'0(60@50)',
		'101(60@50)',
		'2(oops)'
	])('draws nothing for the malformed outline "%s"', (outline) =>
		expect(outlineBlocks(outline, 'ride')).toEqual([])
	);
});

describe('outlineOfSteps', () => {
	it('joins neighbours at the same effort and reads back as the same blocks', () => {
		const outline = outlineOfSteps([
			{ minutes: 5, percent: 50 },
			{ minutes: 5, percent: 50 },
			{ minutes: 1.5, percent: 120 }
		]);
		expect(outline).toBe('600@50 90@120');
		expect(outlineBlocks(outline!, 'ride').map(({ seconds }) => seconds)).toEqual([600, 90]);
	});

	it.each([
		['no steps', []],
		['a step without an effort', [{ minutes: 5 }]],
		['an absolute target', [{ minutes: 5, percent: 50, target: { watts: 200 } }]],
		['an impossible effort', [{ minutes: 5, percent: 0 }]],
		['an impossible length', [{ minutes: Number.NaN, percent: 50 }]]
	])('has no outline for %s', (_name, steps) => expect(outlineOfSteps(steps)).toBeNull());
});
