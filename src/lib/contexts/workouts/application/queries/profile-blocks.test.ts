// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfileAxis, ProfileSegment } from '../../domain/services/profile';
import { drawingOf } from './profile-blocks';

const target = { watts: null, percent: null, pace: null, hr: null };
const segment = (start: number, from: number | null, to = from): ProfileSegment => ({
	start,
	end: start + 60,
	phase: 'main',
	from: target,
	to: target,
	fromValue: from,
	toValue: to,
	zone: null
});
const heights = (axis: ProfileAxis, ftp: number | null, ...values: (number | null)[]) =>
	drawingOf({ axis, segments: values.map((value, at) => segment(at * 60, value)) }, ftp).blocks.map(
		(block) => Math.round(block.from)
	);

describe('drawingOf', () => {
	it('draws a share of threshold when it is known', () => {
		expect(heights('percent', null, 50, 100)).toEqual([50, 100]);
		expect(heights('watts', 200, 100, 220)).toEqual([50, 110]);
		expect(drawingOf({ axis: 'watts', segments: [segment(0, 100, 200)] }, 200)).toEqual({
			blocks: [{ seconds: 60, from: 50, to: 100, zone: null }],
			ofThreshold: true
		});
	});

	it('draws against the hardest step without a threshold, and says so', () => {
		expect(heights('watts', null, 100, 200)).toEqual([50, 100]);
		expect(heights('hr', null, 120, 160)).toEqual([75, 100]);
		// 4:00 per km is harder than 6:00.
		expect(heights('pace', 250, 360, 240)).toEqual([67, 100]);
		expect(drawingOf({ axis: 'pace', segments: [segment(0, 240)] }, 250).ofThreshold).toBe(false);
	});

	it('gives a step without a target its time and no height', () => {
		expect(heights('percent', null, null, 100)).toEqual([0, 100]);
		expect(heights('pace', null, null)).toEqual([0]);
	});
});
