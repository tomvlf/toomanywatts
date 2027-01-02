// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { POINTS, between, outline, phaseSpans, ridge, sketch, heightAt } from './ridge';

describe('outline', () => {
	it('draws the biggest week highest and a goal that is out of reach lower than full height', () => {
		const heights = outline([100, 200, 400, 300], 800, 0);
		expect(heights).toHaveLength(POINTS);
		const top = Math.max(...heights);
		expect(top).toBeCloseTo(0.5, 2);
		// Week three of four, between the short lead-in and the finish.
		expect(heights.indexOf(top) / (POINTS - 1)).toBeCloseTo(3 / 5, 1);
	});

	it('never overshoots a week or goes below the ground', () => {
		const heights = outline([60, 0, 500, 20, 500], 500, 0);
		expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
		expect(Math.max(...heights)).toBeLessThanOrEqual(1);
	});

	it('is flat without weeks, hours or a scale', () => {
		for (const flat of [outline([], 500), outline([0, 0], 500), outline([60], 0)])
			expect(new Set(flat)).toEqual(new Set([0]));
	});
});

it('moves from one outline to the next and lands on it exactly', () => {
	const from = outline([100], 400);
	const to = sketch();
	expect(between(from, to, 0)).toEqual(from.map((value) => expect.closeTo(value, 9)));
	expect(between(from, to, 1)).toEqual(to);
});

describe('ridge', () => {
	it('stays below the title and above the sheet, on phones and wide screens', () => {
		for (const [w, h] of [
			[320, 240],
			[1200, 420]
		] as const) {
			const drawn = ridge(sketch(), w, h, 90, 24, 20);
			expect(Math.min(...drawn.ys)).toBeGreaterThan(90);
			expect(Math.max(...drawn.ys)).toBeLessThan(h - 24);
			expect(drawn.x(0)).toBe(20);
			expect(drawn.x(POINTS - 1)).toBe(w - 20);
			expect(drawn.ys.every(Number.isFinite)).toBe(true);
		}
	});
});

it('knows how high the hill is anywhere in the picture, and is flat beside it', () => {
	const ys = [50, 30, 40];
	expect(heightAt(ys, 20, 240, 20)).toBe(50);
	expect(heightAt(ys, 70, 240, 20)).toBe(40);
	expect(heightAt(ys, 120, 240, 20)).toBe(30);
	expect([heightAt(ys, 0, 240, 20), heightAt(ys, 240, 240, 20)]).toEqual([50, 40]);
});

it('names the stretches of a season, with recovery weeks inside them', () => {
	const phases = [
		'base',
		'base',
		'recovery',
		'base',
		'build',
		'recovery',
		'peak',
		'taper'
	] as const;
	expect(phaseSpans(phases.map((phase) => ({ phase })))).toEqual([
		{ name: 'Base', from: 0, weeks: 4 },
		{ name: 'Build', from: 4, weeks: 2 },
		{ name: 'Peak', from: 6, weeks: 1 },
		{ name: 'Taper', from: 7, weeks: 1 }
	]);
	expect(phaseSpans([])).toEqual([]);
});
