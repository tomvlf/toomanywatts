// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes a length in large figures with small units.
 */

import { hours } from '$lib/shared-kernel/format';
import { unitWords } from '$lib/shared-kernel/locale';

/** The slider's length for the large number, its units apart so they can be set small. */
export function bigLength(minutes: number): readonly Readonly<{ text: string; unit: boolean }>[] {
	const words = unitWords();
	const text = minutes >= 180 ? `3 ${words.hour} +` : hours(minutes);
	return text
		.split(' ')
		.filter((part) => part)
		.map((part) => ({
			text: part,
			unit: part === words.hour || part === words.minute || part === '+'
		}));
}
