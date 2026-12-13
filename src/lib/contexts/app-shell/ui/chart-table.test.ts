// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { chartRows, formatCell, formatX, sortChartRows } from './chart-table';

const day = 86400;
const data = [
	[20000 * day, 20001 * day, 20002 * day],
	[40, 42.25, null],
	[50, 39, 41]
];

describe('chartRows', () => {
	it('turns aligned columns into one row per x with missing values kept null', () => {
		expect(chartRows(data)).toEqual([
			{ index: 0, x: 20000 * day, values: [40, 50] },
			{ index: 1, x: 20001 * day, values: [42.25, 39] },
			{ index: 2, x: 20002 * day, values: [null, 41] }
		]);
	});
	it('drops rows without a usable x and treats NaN as missing', () => {
		expect(
			chartRows([
				[1, NaN, 3],
				[NaN, 2, undefined]
			])
		).toEqual([
			{ index: 0, x: 1, values: [null] },
			{ index: 2, x: 3, values: [null] }
		]);
	});
	it('reads typed-array columns as canvas charts may pass them', () => {
		expect(chartRows([Float64Array.of(1, 2), Float64Array.of(5, NaN)])).toEqual([
			{ index: 0, x: 1, values: [5] },
			{ index: 1, x: 2, values: [null] }
		]);
	});
	it('handles an empty chart', () => {
		expect(chartRows([])).toEqual([]);
	});
});

describe('sortChartRows', () => {
	const rows = chartRows(data);
	it('sorts by x or any series, missing values last both ways', () => {
		expect(sortChartRows(rows, { column: -1, descending: true }).map((r) => r.index)).toEqual([
			2, 1, 0
		]);
		expect(sortChartRows(rows, { column: 0, descending: true }).map((r) => r.index)).toEqual([
			1, 0, 2
		]);
		expect(sortChartRows(rows, { column: 0, descending: false }).map((r) => r.index)).toEqual([
			0, 1, 2
		]);
		expect(sortChartRows(rows, { column: 1, descending: false }).map((r) => r.index)).toEqual([
			1, 2, 0
		]);
	});
	it('keeps ties and double gaps in their original order', () => {
		const gaps = chartRows([
			[1, 2, 3],
			[null, 5, null]
		]);
		expect(sortChartRows(gaps, { column: 0, descending: true }).map((r) => r.index)).toEqual([
			1, 0, 2
		]);
		const ties = chartRows([
			[1, 2, 3],
			[7, 7, 7]
		]);
		expect(sortChartRows(ties, { column: 0, descending: true }).map((r) => r.index)).toEqual([
			0, 1, 2
		]);
	});
	it('does not modify its input', () => {
		const copy = [...rows];
		sortChartRows(rows, { column: -1, descending: true });
		expect(rows).toEqual(copy);
	});
});

describe('formatting', () => {
	it('shows dates for time charts and seconds otherwise', () => {
		expect(formatX(20000 * day, true)).toBe('2024-10-04');
		expect(formatX(300.4, false)).toBe('300 s');
	});
	it('keeps missing values as -- and rounds the rest to one decimal', () => {
		expect(formatCell(null)).toBe('--');
		expect(formatCell(42.25)).toBe('42.3');
		expect(formatCell(0)).toBe('0.0');
	});
});
