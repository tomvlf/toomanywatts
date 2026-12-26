// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes a length in large figures with small units.
 */

import { hours } from '$lib/shared-kernel/format';
/** The slider's length for the large number, its units apart so they can be set small. */
export function bigLength(minutes: number): readonly Readonly<{ text: string; unit: boolean }>[] {
	return (minutes >= 180 ? '3 h +' : hours(minutes))
		.split(/ ?(h|min|\+) ?/)
		.map((text, i) => ({ text, unit: i % 2 === 1 }))
		.filter(({ text }) => text);
}
