// SPDX-License-Identifier: Apache-2.0
// A library row's stored outline as the steps the app draws (ui/effort/EffortShape.svelte).
import type { EffortBlock } from '$lib/shared-kernel/effort';
import { outlineBlocks, type LibraryWorkoutDto } from '../../application/dto';

/** Empty when the workout has no outline: nothing is drawn, never a guess. */
export const blocksOf = (
	item: Pick<LibraryWorkoutDto, 'outline' | 'sport'>
): readonly EffortBlock[] => (item.outline ? outlineBlocks(item.outline, item.sport) : []);
