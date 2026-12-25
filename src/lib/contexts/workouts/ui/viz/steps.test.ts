// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfileSegment } from '../../application/queries/workout-profile';
import { stepRows } from './steps';

const target = { watts: null, percent: null, pace: null, hr: null };
/** Steps as [seconds, % of threshold], one after the other. */
function steps(...list: readonly (readonly [number, number])[]): { segments: ProfileSegment[] } {
	let start = 0;
	return {
		segments: list.map(([seconds, percent]) => {
			const from = start;
			start += seconds;
			return {
				start: from,
				end: start,
				phase: 'main',
				cadence: null,
				from: target,
				to: target,
				fromValue: percent,
				toValue: percent,
				zone: null
			};
		})
	};
}
const shown = (profile: { segments: ProfileSegment[] }) =>
	stepRows(profile).map(({ repeat, parts }) => [
		repeat,
		...parts.map((part) => part.end - part.start)
	]);

describe('stepRows', () => {
	it('shows a set by the length of its parts, not by its total', () => {
		const rows = stepRows(
			steps([600, 60], [720, 90], [180, 55], [720, 90], [180, 55], [720, 90], [180, 55], [300, 50])
		);
		expect(rows.map((row) => [row.repeat, row.parts.length, row.start, row.end])).toEqual([
			[1, 1, 0, 600],
			[3, 2, 600, 3300],
			[1, 1, 3300, 3600]
		]);
		expect(rows[1]!.parts.map((part) => part.end - part.start)).toEqual([720, 180]);
	});

	it('folds one step that repeats, and a set of three', () => {
		expect(shown(steps([60, 100], [60, 100], [60, 100]))).toEqual([[3, 60]]);
		expect(shown(steps([60, 100], [30, 120], [90, 50], [60, 100], [30, 120], [90, 50]))).toEqual([
			[2, 60, 30, 90]
		]);
	});

	it('takes the shorter of two sets that cover the same steps', () => {
		expect(
			shown(
				steps(
					...Array.from(
						{ length: 4 },
						() =>
							[
								[30, 120],
								[30, 50]
							] as const
					).flat()
				)
			)
		).toEqual([[4, 30, 30]]);
	});

	it('shows an even staircase as one step from its first to its last target', () => {
		const rows = stepRows(steps([60, 51], [60, 54], [60, 57], [60, 60], [720, 90], [60, 55]));
		expect(
			rows.map((row) => [row.start, row.end, row.parts[0]!.fromValue, row.parts[0]!.toValue])
		).toEqual([
			[0, 240, 51, 60],
			[240, 960, 90, 90],
			[960, 1020, 55, 55]
		]);
	});

	it('keeps three steps, and steps with a jump, as they are', () => {
		expect(shown(steps([60, 51], [60, 54], [60, 57]))).toHaveLength(3);
		expect(shown(steps([60, 50], [60, 70], [60, 90], [60, 110]))).toHaveLength(4);
	});

	it('keeps steps of another length apart', () => {
		expect(shown(steps([60, 100], [120, 100], [180, 100]))).toEqual([
			[1, 60],
			[1, 120],
			[1, 180]
		]);
		expect(stepRows({ segments: [] })).toEqual([]);
	});
});
