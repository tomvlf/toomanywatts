// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "whose work is this app built on?".
 */

import { CREDITS } from '../../domain/credits';
import type { CreditsDto } from '../dto';

/** What Settings shows under Licenses & credits; the full texts are in static/licenses.txt. */
export const readCredits = (): CreditsDto => CREDITS;
