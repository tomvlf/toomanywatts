// SPDX-License-Identifier: Apache-2.0
import { formatClock } from '$lib/shared-kernel/units';
import { formatDate, formatNumber } from '$lib/shared-kernel/format';
import {
	weekdayIndex,
	type ActivityListItemDto
} from '../../application/queries/activity-calendar';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word (not a function or the zones record). */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
/**
 * Read a word when it is shown, not when this module loads: the layout re-mounts the pages on a
 * language switch, so a getter speaks the new words. Module-level lists keep their shape.
 */
const w = (key: Word): string => messages()[key];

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
	/** The unique name of the column. */
	key: ColumnKey;
	/** Header text; `long` names it in the column picker and for screen readers. */
	label: string;
	/** The full name. */
	long: string;
	/** Whether it holds numbers. */
	numeric: boolean;
	/** Always shown: the row needs its date and title to be found and opened. */
	fixed?: boolean;
	/** Summed in the totals row. */
	total?: boolean;
	/** Takes the value out of an activity. */
	value(item: ActivityListItemDto): number | string | null;
}>;

/** Every column the activities table can show, in display order. */
export const COLUMNS: readonly Column[] = [
	{
		key: 'date',
		get label() {
			return w('stat_date');
		},
		get long() {
			return w('stat_date');
		},
		numeric: false,
		fixed: true,
		value: (item) => item.recordedAt
	},
	{
		key: 'title',
		get label() {
			return w('stat_title');
		},
		get long() {
			return w('stat_title');
		},
		numeric: false,
		fixed: true,
		value: (item) => activityTitle(item).toLocaleLowerCase()
	},
	{
		key: 'distance',
		get label() {
			return w('stat_dist_short');
		},
		get long() {
			return w('stat_distance');
		},
		numeric: true,
		total: true,
		value: (item) => item.distanceM
	},
	{
		key: 'elevation',
		get label() {
			return w('stat_elev_short');
		},
		get long() {
			return w('stat_elevation_gain');
		},
		numeric: true,
		total: true,
		value: (item) => item.elevationGainM
	},
	{
		key: 'moving',
		get label() {
			return w('stat_moving_time');
		},
		get long() {
			return w('stat_moving_time');
		},
		numeric: true,
		total: true,
		value: (item) => item.movingSeconds
	},
	{
		key: 'speed',
		get label() {
			return w('stat_speed');
		},
		get long() {
			return w('stat_average_speed');
		},
		numeric: true,
		value: (item) => item.avgSpeedKmh
	},
	{
		key: 'hr',
		get label() {
			return w('stat_hr');
		},
		get long() {
			return w('stat_average_hr');
		},
		numeric: true,
		value: (item) => item.avgHr
	},
	{
		key: 'work',
		get label() {
			return w('stat_work_short');
		},
		get long() {
			return w('stat_work');
		},
		numeric: true,
		total: true,
		value: (item) => item.workKj
	},
	{
		key: 'power',
		get label() {
			return w('stat_power');
		},
		get long() {
			return w('stat_average_power');
		},
		numeric: true,
		value: (item) => item.avgPower
	},
	{
		key: 'best5s',
		get label() {
			return w('stat_best_5s');
		},
		get long() {
			return w('stat_best_5s_long');
		},
		numeric: true,
		value: (item) => item.best5sWatts
	},
	{
		key: 'best5sKg',
		get label() {
			return w('stat_w_per_kg');
		},
		get long() {
			return w('stat_best_5s_kg_long');
		},
		numeric: true,
		value: (item) => item.best5sWattsPerKg
	},
	{
		key: 'load',
		get label() {
			return w('stat_load');
		},
		get long() {
			return w('training_load');
		},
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
	/** The words to look for. */
	search: string;
	/** Local calendar days, inclusive. */
	from: string | null;
	/** The last day; null means no limit. */
	to: string | null;
	/** The shortest distance, in kilometres; null means no limit. */
	minKm: number | null;
	/** The longest distance, in kilometres; null means no limit. */
	maxKm: number | null;
	/** The least metres climbed; null means no limit. */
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
	/** The column the list is sorted by. */
	sortKey: ColumnKey;
	/** Whether the largest comes first. */
	descending: boolean;
	/** How many rows may be shown. */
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

/** The names of days and months. */
type DateNames = Readonly<{ weekdays: readonly string[]; months: readonly string[] }>;

/** The 7 weekday and 12 month names, made once per search instead of per activity. */
function dateNames(): DateNames {
	return {
		// 1 January 2024 was a Monday.
		weekdays: Array.from({ length: 7 }, (_, i) =>
			formatDate(`2024-01-0${i + 1}`, 'weekday').toLowerCase()
		),
		months: Array.from({ length: 12 }, (_, i) =>
			formatDate(`2024-${String(i + 1).padStart(2, '0')}-01`, 'month').toLowerCase()
		)
	};
}

/** The words a day can be found by: Thursday, 24, December, 2026. */
const dateWords = (day: string, { weekdays, months }: DateNames) => [
	weekdays[weekdayIndex(day)],
	String(Number(day.slice(8))),
	months[Number(day.slice(5, 7)) - 1],
	day.slice(0, 4)
];

/** Names match from their start ("dec"); numbers only whole, so 20 is not the year 2026. */
const saysDate = (date: readonly string[], word: string) =>
	date.some((part) => (/^\d+$/.test(word) ? part === word : part.startsWith(word)));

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
	const names = words.length ? dateNames() : null;
	return items.filter((item) => {
		if (words.length) {
			const text = `${item.name ?? ''} ${item.sportLabel} ${item.kindLabel}`.toLocaleLowerCase();
			const date = item.recordedAt === null ? [] : dateWords(dayOf(item.recordedAt), names!);
			if (!words.every((word) => text.includes(word) || saysDate(date, word))) return false;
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
	return sortByValue(items, column.value, descending);
}

/** Sorts by any value; missing ones come last. */
function sortByValue(
	items: readonly ActivityListItemDto[],
	value: Column['value'],
	descending: boolean
) {
	return [...items].sort((a, b) => {
		const left = value(a);
		const right = value(b);
		if (left === right) return 0;
		if (left === null) return 1;
		if (right === null) return -1;
		const order =
			typeof left === 'string' ? left.localeCompare(String(right)) : left > Number(right) ? 1 : -1;
		return descending ? -order : order;
	});
}

/** An order for a list without columns. */
export type SortId = 'newest' | 'oldest' | 'longest' | 'farthest' | 'climbing' | 'load';
/** The orders to choose from; the first is where it starts. */
export const SORTS: readonly Readonly<{
	/** The unique name of the order. */
	id: SortId;
	/** Its name on screen. */
	label: string;
	/** The value to sort by. */
	value: Column['value'];
	/** Whether the smallest comes first. */
	up?: boolean;
}>[] = [
	{
		id: 'newest',
		get label() {
			return w('sort_newest');
		},
		value: (item) => item.recordedAt
	},
	{
		id: 'oldest',
		get label() {
			return w('sort_oldest');
		},
		value: (item) => item.recordedAt,
		up: true
	},
	{
		id: 'longest',
		get label() {
			return w('sort_longest');
		},
		value: (item) => item.durationMinutes
	},
	{
		id: 'farthest',
		get label() {
			return w('sort_farthest');
		},
		value: (item) => item.distanceM
	},
	{
		id: 'climbing',
		get label() {
			return w('sort_most_climbing');
		},
		value: (item) => item.elevationGainM
	},
	{
		id: 'load',
		get label() {
			return w('sort_highest_load');
		},
		value: (item) => item.tss
	}
];

/** The activities in one of those orders; missing values last. */
export function sortBy(items: readonly ActivityListItemDto[], id: SortId): ActivityListItemDto[] {
	const { value, up } = SORTS.find((sort) => sort.id === id) ?? SORTS[0];
	return sortByValue(items, value, !up);
}

/** What the search dialog keeps for coming back to it. */
export type Search = Readonly<{
	/** The words and limits. */
	filters: ListFilters;
	/** The order. */
	sort: SortId;
	/** Rows shown, and how far they were scrolled. */
	shown: number;
	/** How far the list was scrolled, in pixels. */
	top: number;
	/** The order and the rows of the table that a wide screen shows. */
	table: ListPlace;
}>;
/** A search not started yet. */
export const NEW_SEARCH: Search = {
	filters: NO_FILTERS,
	sort: 'newest',
	shown: 50,
	top: 0,
	table: LIST_START
};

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

/** What is shown for a missing value. */
const MISSING: Formatted = { value: '--', unit: '' };
/** A number with a fixed number of decimals. */
const number = (value: number, digits = 0) => formatNumber(value, digits, true);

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
			return total
				? { value: number(value / 3600), unit: 'h' }
				: { value: formatClock(value), unit: '' };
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
