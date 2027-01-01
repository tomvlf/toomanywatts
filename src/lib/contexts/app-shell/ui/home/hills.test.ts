// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { EffortBlock } from '$lib/shared-kernel/effort';
import { hillsOf, labelsOn } from './hills';

/** One step of `minutes` at a steady `percent` of the threshold. */
const step = (minutes: number, percent: number): EffortBlock => ({
	seconds: minutes * 60,
	from: percent,
	to: percent,
	zone: null
});
/** The same steps a number of times. */
const times = (count: number, ...steps: EffortBlock[]) =>
	Array.from({ length: count }, () => steps).flat();
/** The words above the hills of a workout. */
const words = (...blocks: EffortBlock[]) => hillsOf(blocks, 60).names.map(({ text }) => text);

it('gives long intervals a hill and words of their own', () => {
	const blocks = [step(12, 55), ...times(2, step(12, 92), step(5, 50)), step(12, 92), step(17, 48)];
	expect(words(...blocks)).toEqual(['12 min', '12 min', '12 min']);
	expect(hillsOf(blocks, 75).steps.filter(([, share]) => share >= 0.75)).toHaveLength(3);
});

it('says a set of short intervals once', () => {
	expect(words(step(15, 55), ...times(5, step(3, 110), step(3, 50)), step(15, 50))).toEqual([
		'5 × 3 min'
	]);
	expect(words(step(12, 55), ...times(20, step(0.5, 120), step(0.5, 50)), step(10, 50))).toEqual([
		'20 × 30 s'
	]);
});

it('keeps the metres of swim efforts in their set labels', () => {
	const swim = { ...step(3, 110), metres: 100 };
	expect(words(step(15, 55), ...times(5, swim, step(3, 50)), step(15, 50))).toEqual([
		'5 × 100 m'
	]);
});

it('keeps sets with a long rest between them apart', () => {
	const set = times(10, step(0.5, 120), step(0.5, 50));
	expect(
		words(step(10, 55), ...set, step(6, 50), ...set, step(6, 50), ...set, step(8, 50))
	).toEqual(['10 × 30 s', '10 × 30 s', '10 × 30 s']);
});

it('joins steps without a rest, and leaves the short openers of a warm-up out', () => {
	const over = times(4, step(2, 95), step(1, 105));
	expect(words(step(10, 60), step(1, 85), step(4, 55), ...over, step(5, 50), ...over)).toEqual([
		'12 min',
		'12 min'
	]);
});

it('adds the minutes of a set with parts of different lengths up', () => {
	const pyramid = [1, 2, 3, 4, 3, 2, 1].flatMap((minutes) => [step(minutes, 105), step(1, 50)]);
	expect(words(step(15, 55), ...pyramid, step(20, 50))).toEqual(['16 min']);
});

it('never fills a long rest up, and keeps a sprint wide enough to see', () => {
	const { steps } = hillsOf([step(20, 60), ...times(4, step(1 / 6, 200), step(9, 60))], 57);
	const hard = steps.filter(([, share]) => share >= 0.75);
	expect(hard).toHaveLength(4);
	for (const [minutes] of hard) expect(minutes).toBeGreaterThan(1);
	expect(steps.reduce((total, [minutes]) => total + minutes, 0)).toBeCloseTo(56.67, 1);
});

it('draws one low hill for an easy ride and for a workout without known steps', () => {
	expect(hillsOf(null, 90)).toEqual({ steps: [[90, 0.6]], names: [] });
	expect(hillsOf([], 0)).toEqual({ steps: [[1, 0.6]], names: [] });
	expect(words(step(10, 50), step(70, 65), step(10, 50))).toEqual([]);
});

it('puts words between the hills they belong to, inside the picture', () => {
	const tops = [
		{ x: 4, y: 90, min: 3 },
		{ x: 200, y: 80, min: 3 },
		{ x: 300, y: 70, min: 3 }
	];
	const names = [
		{ text: '3 min', from: 0, to: 0 },
		{ text: '2 × 3 min', from: 1, to: 2 },
		{ text: '1 min', from: 3, to: 3 }
	];
	expect(labelsOn(names, tops, 390)).toEqual([
		{ text: '3 min', x: 33, y: 90 },
		{ text: '2 × 3 min', x: 250, y: 70 }
	]);
});
