// SPDX-License-Identifier: Apache-2.0
import type { ActivityListItemDto } from '../../application/queries/activity-calendar';

/**
 * The activity table's columns, filters, sorting and totals: pure, so the table component
 * only renders. Missing values stay null, show `--`, sort last and are left out of totals.
 */
export type ColumnKey =
	| 'date'
	| 'title'
	| 'distance'
	| 'elevation'
	| 'moving'
	| 'speed'
	| 'hr'
	| 'work'
	| 'power'
	| 'best5s'
	| 'best5sKg'
	| 'load';

/** One column of the activities table. */
export type Column = Readonly<{
	key: ColumnKey;
	/** Header text; `long` names it in the column picker and for screen readers. */
	label: string;
	long: string;
	numeric: boolean;
	/** Always shown: the row needs its date and title to be found and opened. */
	fixed?: boolean;
	/** Summed in the totals row. */
	total?: boolean;
	value(item: ActivityListItemDto): number | string | null;
}>;

/** Every column the activities table can show, in display order. */
export const COLUMNS: readonly Column[] = [
	{
		key: 'date',
		label: 'Date',
		long: 'Date',
		numeric: false,
		fixed: true,
		value: (item) => item.recordedAt
	},
	{
		key: 'title',
		label: 'Title',
		long: 'Title',
		numeric: false,
		fixed: true,
		value: (item) => activityTitle(item).toLocaleLowerCase()
	},
	{
		key: 'distance',
		label: 'Dist.',
		long: 'Distance',
		numeric: true,
		total: true,
		value: (item) => item.distanceM
	},
	{
		key: 'elevation',
		label: 'Elev.',
		long: 'Elevation gain',
		numeric: true,
		total: true,
		value: (item) => item.elevationGainM
	},
	{
		key: 'moving',
		label: 'Moving time',
		long: 'Moving time',
		numeric: true,
		total: true,
		value: (item) => item.movingSeconds
	},
	{
		key: 'speed',
		label: 'Speed',
		long: 'Average speed',
		numeric: true,
		value: (item) => item.avgSpeedKmh
	},
	{
		key: 'hr',
		label: 'HR',
		long: 'Average heart rate',
		numeric: true,
		value: (item) => item.avgHr
	},
	{
		key: 'work',
		label: 'Work',
		long: 'Work',
		numeric: true,
		total: true,
		value: (item) => item.workKj
	},
	{
		key: 'power',
		label: 'Power',
		long: 'Average power',
		numeric: true,
		value: (item) => item.avgPower
	},
	{
		key: 'best5s',
		label: 'Best 5s',
		long: 'Best 5-second power',
		numeric: true,
		value: (item) => item.best5sWatts
	},
	{
		key: 'best5sKg',
		label: 'W/kg',
		long: 'Best 5-second power per kg',
		numeric: true,
		value: (item) => item.best5sWattsPerKg
	},
	{
		key: 'load',
		label: 'Load',
		long: 'Training load',
		numeric: true,
		total: true,
		value: (item) => item.tss
	}
];

/** Columns shown until the athlete picks others. */
export const DEFAULT_COLUMNS: readonly ColumnKey[] = COLUMNS.map((column) => column.key);

/** The visible columns in table order; fixed ones are always kept. */
export function visibleColumns(chosen: readonly ColumnKey[]): Column[] {
	return COLUMNS.filter((column) => column.fixed || chosen.includes(column.key));
}

/** The source's title, else its kind or sport: an untitled import is still findable and openable. */
export const activityTitle = (item: ActivityListItemDto) => item.name ?? item.kindLabel;

/** List-only filters; null or empty means not filtering on it. */
export type ListFilters = Readonly<{
	search: string;
	/** Local calendar days, inclusive. */
	from: string | null;
	to: string | null;
	minKm: number | null;
	maxKm: number | null;
	minElevation: number | null;
}>;

/** The activities list with no filter applied. */
export const NO_FILTERS: ListFilters = {
	search: '',
	from: null,
	to: null,
	minKm: null,
	maxKm: null,
	minElevation: null
};

/** How far a reader is in the list: its order, and the rows shown for one set of filters. */
export type ListPlace = Readonly<{
	sortKey: ColumnKey;
	descending: boolean;
	shown: number;
	/** How many of those are on the page: the first screen at once, the others right after. */
	drawn: number;
	/** The filters `shown` counts for; under other filters the list starts at its first page. */
	filters: string;
}>;

/** Rows per page of the table. */
export const PAGE_ROWS = 100;

/** Latest first, one page. */
export const LIST_START: ListPlace = {
	sortKey: 'date',
	descending: true,
	shown: PAGE_ROWS,
	drawn: 0,
	filters: ''
};

/** Rows to show under these filters. */
export const rowsShown = (place: ListPlace, filters: string) =>
	place.filters === filters ? place.shown : PAGE_ROWS;

/** Rows added per task while the rest of the list is drawn, each well under 50 ms. */
const DRAW_STEP = 10;
/** Lowest a row can be, in CSS pixels. */
const ROW_PX = 40;

/**
 * Rows to have on the page now. A list opens with what fills the screen, so it appears at
 * once; a place that Back returns to keeps every row it had, so its scroll position exists.
 */
export const rowsDrawn = (place: ListPlace, filters: string, screenPx: number) =>
	Math.min(
		rowsShown(place, filters),
		Math.max(place.filters === filters ? place.drawn : 0, Math.ceil(screenPx / ROW_PX))
	);

/** The place with the next few rows on the page. */
export const drawMore = (place: ListPlace, filters: string, drawn: number): ListPlace => ({
	...place,
	filters,
	shown: rowsShown(place, filters),
	drawn: drawn + DRAW_STEP
});

/** How many list filters are active, for the drawer button. */
export function activeFilterCount(filters: ListFilters): number {
	return [
		filters.search.trim() !== '',
		filters.from !== null,
		filters.to !== null,
		filters.minKm !== null,
		filters.maxKm !== null,
		filters.minElevation !== null
	].filter(Boolean).length;
}

/**
 * Keep the activities that pass every active filter. A range filter on a value the
 * activity lacks excludes it: an unknown distance is not known to be over 50 km.
 */
export function filterActivities(
	items: readonly ActivityListItemDto[],
	filters: ListFilters,
	dayOf: (time: number) => string
): ActivityListItemDto[] {
	const words = filters.search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
	return items.filter((item) => {
		if (words.length) {
			const text = `${item.name ?? ''} ${item.sportLabel} ${item.kindLabel}`.toLocaleLowerCase();
			if (!words.every((word) => text.includes(word))) return false;
		}
		if (filters.from !== null || filters.to !== null) {
			if (item.recordedAt === null) return false;
			const day = dayOf(item.recordedAt);
			if (filters.from !== null && day < filters.from) return false;
			if (filters.to !== null && day > filters.to) return false;
		}
		const km = item.distanceM === null ? null : item.distanceM / 1000;
		if (filters.minKm !== null && (km === null || km < filters.minKm)) return false;
		if (filters.maxKm !== null && (km === null || km > filters.maxKm)) return false;
		if (
			filters.minElevation !== null &&
			(item.elevationGainM === null || item.elevationGainM < filters.minElevation)
		)
			return false;
		return true;
	});
}

/** Sort by one column; missing values sort last in either direction. */
export function sortActivities(
	items: readonly ActivityListItemDto[],
	key: ColumnKey,
	descending: boolean
): ActivityListItemDto[] {
	const column = COLUMNS.find((entry) => entry.key === key) ?? COLUMNS[0];
	return [...items].sort((a, b) => {
		const left = column.value(a);
		const right = column.value(b);
		if (left === right) return 0;
		if (left === null) return 1;
		if (right === null) return -1;
		const order =
			typeof left === 'string' ? left.localeCompare(String(right)) : left > Number(right) ? 1 : -1;
		return descending ? -order : order;
	});
}

/** A column's sum over the activities that have it, and how many do. */
export type ColumnTotal = Readonly<{ sum: number | null; counted: number }>;

/** Totals of the summed columns, simulations left out as in every other total. */
export function columnTotals(
	items: readonly ActivityListItemDto[]
): Partial<Record<ColumnKey, ColumnTotal>> {
	const totals: Partial<Record<ColumnKey, ColumnTotal>> = {};
	for (const column of COLUMNS) {
		if (!column.total) continue;
		let sum = 0;
		let counted = 0;
		for (const item of items) {
			const value = column.value(item);
			if (item.simulated || typeof value !== 'number') continue;
			sum += value;
			counted++;
		}
		totals[column.key] = { sum: counted ? sum : null, counted };
	}
	return totals;
}

/** A value and its unit, shown smaller; null value means `--`. */
export type Formatted = Readonly<{ value: string; unit: string }>;

const MISSING: Formatted = { value: '--', unit: '' };
// Making a formatter costs far more than using it, and a page of the table formats a thousand cells.
const formats = [0, 1, 2].map(
	(digits) =>
		new Intl.NumberFormat(undefined, {
			minimumFractionDigits: digits,
			maximumFractionDigits: digits
		})
);
const number = (value: number, digits: 0 | 1 | 2 = 0) => formats[digits].format(value);

/** h:mm:ss, or m:ss under an hour. */
export function clock(seconds: number): string {
	const whole = Math.round(seconds);
	const h = Math.floor(whole / 3600);
	const m = Math.floor((whole % 3600) / 60);
	const s = String(whole % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** One cell's display; totals use whole units because their precision is not the rows'. */
export function formatCell(key: ColumnKey, value: number | null, total = false): Formatted {
	if (value === null) return MISSING;
	switch (key) {
		case 'distance': {
			const km = value / 1000;
			return { value: number(km, total || km >= 100 ? 0 : 2), unit: 'km' };
		}
		case 'elevation':
			return { value: number(value), unit: 'm' };
		case 'moving':
			return total ? { value: number(value / 3600), unit: 'h' } : { value: clock(value), unit: '' };
		case 'speed':
			return { value: number(value, 1), unit: 'km/h' };
		case 'hr':
			return { value: number(value), unit: 'bpm' };
		case 'work':
			return { value: number(value), unit: 'kJ' };
		case 'power':
		case 'best5s':
			return { value: number(value), unit: 'W' };
		case 'best5sKg':
			return { value: number(value, 2), unit: 'W/kg' };
		case 'load':
			return { value: number(value), unit: '' };
		default:
			return { value: String(value), unit: '' };
	}
}
