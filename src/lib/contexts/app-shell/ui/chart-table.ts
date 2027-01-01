// SPDX-License-Identifier: Apache-2.0

import { formatNumber } from '$lib/shared-kernel/format';

/**
 * A canvas chart's accessible twin (DESIGN.md rules 1 and 6): one row per x value with every
 * series as a column, sortable by any column. Missing values stay null and display `--`.
 */
export type ChartRow = Readonly<{ index: number; x: number; values: readonly (number | null)[] }>;

/** Column -1 is the x column; 0..n-1 are the series in label order. */
export type ChartSort = Readonly<{ column: number; descending: boolean }>;

/** Canvas chart data may hold typed arrays, so columns are read as array-likes. */
export type ChartColumns = readonly ArrayLike<number | null | undefined>[];

/** Turn chart columns into table rows, so every chart has a readable table beside it. */
export function chartRows(data: ChartColumns): ChartRow[] {
	const [xs = [], ...series] = data;
	return Array.from(xs).flatMap((x, index) =>
		typeof x === 'number' && Number.isFinite(x)
			? [
					{
						index,
						x,
						values: series.map((column) => {
							const value = column[index];
							return typeof value === 'number' && Number.isFinite(value) ? value : null;
						})
					}
				]
			: []
	);
}

/** Stable sort with missing values last in either direction, so `--` never leads. */
export function sortChartRows(rows: readonly ChartRow[], sort: ChartSort): ChartRow[] {
	/** The value to sort a row by. */
	const pick = (row: ChartRow) => (sort.column < 0 ? row.x : (row.values[sort.column] ?? null));
	return [...rows].sort((a, b) => {
		const x = pick(a);
		const y = pick(b);
		if (x === null && y === null) return a.index - b.index;
		if (x === null) return 1;
		if (y === null) return -1;
		return (sort.descending ? y - x : x - y) || a.index - b.index;
	});
}

/** Dates for time charts (Unix seconds, UTC days), elapsed seconds otherwise. */
export function formatX(x: number, time: boolean): string {
	if (time) return new Date(x * 1000).toISOString().slice(0, 10);
	return `${Math.round(x)} s`;
}

/** One table cell: one decimal, or `--` when not measured. */
export const formatCell = (value: number | null) =>
	value === null ? '--' : formatNumber(value, 1, true);
