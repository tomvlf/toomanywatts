// SPDX-License-Identifier: Apache-2.0
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

/** Format a size in decimal units; an unknown size reads `--`, never zero. */
export function bytes(value: number | null): string {
	if (value === null) return '--';
	const units = ['B', 'kB', 'MB', 'GB', 'TB'];
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit++;
	}
	return `${number.format(value)} ${units[unit]}`;
}
