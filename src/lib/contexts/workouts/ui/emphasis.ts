// SPDX-License-Identifier: Apache-2.0
/**
 * @file The words for each kind of effort.
 */

import { EMPHASIS_NAMES } from '$lib/shared-kernel/effort';
import type { LibraryWorkoutDto } from '../application/dto';

/** What each kind of effort is called on screen. */
export const emphasisLabels = EMPHASIS_NAMES;

/** The effort a library row shows. Local workouts have no calibrated effort, so they say whose they are. */
export const effortLabel = (item: Pick<LibraryWorkoutDto, 'emphasis' | 'source'>): string =>
	item.emphasis
		? emphasisLabels[item.emphasis]
		: item.source === 'basic'
			? 'Basic'
			: 'Your workout';
