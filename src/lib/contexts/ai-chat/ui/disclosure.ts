// SPDX-License-Identifier: Apache-2.0
/**
 * @file The text that tells the athlete what is sent before anything is sent.
 */

import { messages } from './messages';

/**
 * One disclosure for every AI surface: what a request contains and where it goes. Reads the
 * active locale when called, never at module load, so a language switch speaks at once. Its
 * meaning is fixed by the platform rules; the words live in the message catalog.
 */
export const aiRequestDisclosure = (): string => messages().ai_request_disclosure;
