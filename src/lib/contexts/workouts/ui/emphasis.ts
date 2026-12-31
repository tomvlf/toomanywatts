// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words for each kind of effort.
 */

import { emphasisName } from '$lib/shared-kernel/effort';
import type { LibraryWorkoutDto } from '../application/dto';
import { messages } from './messages';

/** The effort a library row shows. Local workouts have no calibrated effort, so they say whose they are. */
export const effortLabel = (item: Pick<LibraryWorkoutDto, 'emphasis' | 'source'>): string => {
	const m = messages();
	return item.emphasis
		? emphasisName(item.emphasis)
		: item.source === 'basic'
			? m.basic
			: m.your_workout;
};
