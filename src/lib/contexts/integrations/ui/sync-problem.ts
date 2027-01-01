// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts what went wrong in a sync into words.
 */

import { PLAN_ELSEWHERE } from '../application/dto';
import { messages } from './messages';

/** The problem of the last sync as the page shows it. */
export const syncProblem = (message: string): string =>
	message === PLAN_ELSEWHERE ? messages().plan_elsewhere : message;
