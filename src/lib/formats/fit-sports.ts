// SPDX-License-Identifier: Apache-2.0
/**
 * @file Which sports can be uploaded as a FIT file.
 */

import type { SportId } from '$lib/shared-kernel/sports';

/**
 * The FIT `sport` codes the encoder writes, by sport ID. A sport is uploadable once its FIT
 * code is listed here; every other one is refused rather than written under another sport.
 * Kept apart from the codec so the main thread can read it without loading the codec.
 */
export const FIT_SPORT_CODES: Readonly<Record<SportId, number>> = Object.freeze({
	ride: 2,
	run: 1,
	swim: 5,
	row: 15
});
