// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes a size in words, such as "12 MB".
 */

import { formatNumber } from '$lib/shared-kernel/format';
/** Format a size in decimal units; an unknown size reads `--`, never zero. */
export function bytes(value: number | null): string {
	if (value === null) return '--';
	const units = ['B', 'kB', 'MB', 'GB', 'TB'];
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit++;
	}
	return `${formatNumber(value, 1)} ${units[unit]}`;
}
