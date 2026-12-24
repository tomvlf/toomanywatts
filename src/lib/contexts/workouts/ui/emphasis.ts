// SPDX-License-Identifier: Apache-2.0
import type { Emphasis, LibraryWorkoutDto } from '../application/dto';

/** What each kind of effort is called on screen. */
export const emphasisLabels: Readonly<Record<Emphasis, string>> = {
	recovery: 'Recovery',
	endurance: 'Endurance',
	tempo: 'Tempo',
	sweetspot: 'Sweet spot',
	threshold: 'Threshold',
	vo2: 'VO2 max',
	anaerobic: 'Anaerobic',
	test: 'Fitness test'
};

/** The effort a library row shows. Local workouts have no calibrated effort, so they say whose they are. */
export const effortLabel = (item: Pick<LibraryWorkoutDto, 'emphasis' | 'source'>): string =>
	item.emphasis
		? emphasisLabels[item.emphasis]
		: item.source === 'basic'
			? 'Basic'
			: 'Your workout';
