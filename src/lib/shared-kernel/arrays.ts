// SPDX-License-Identifier: Apache-2.0
/*
 * Array helpers that work at any length. Spreading an array into call arguments
 * (`push(...items)`, `Math.max(...values)`) throws a RangeError in V8 beyond roughly
 * 100,000 elements, and a day-long 1 Hz track or a long imported ultra reaches that.
 */

/** The sum of a list; zero for an empty one. */
export const total = (values: readonly number[]): number =>
	values.reduce((sum, value) => sum + value, 0);

/** Append every item in order without spreading it into call arguments; returns the target. */
export function append<T>(target: T[], items: Iterable<T>): T[] {
	for (const item of items) target.push(item);
	return target;
}

/** The smallest and largest value, or null for an empty list. NaN never wins. */
export function extent(values: Iterable<number>): readonly [number, number] | null {
	let low = Infinity;
	let high = -Infinity;
	for (const value of values) {
		if (value < low) low = value;
		if (value > high) high = value;
	}
	return low <= high ? [low, high] : null;
}

/** The list without doubles: the first item of every key stays. Lists on screen need one of each. */
export function uniqueBy<T>(items: readonly T[], key: (item: T) => unknown): T[] {
	const seen = new Set<unknown>();
	return items.filter((item) => {
		const name = key(item);
		return !seen.has(name) && seen.add(name);
	});
}
