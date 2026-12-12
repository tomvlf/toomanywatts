// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
export { parseZwo } from './zwo';
/** Report unavailable route decoding to Outdoor rather than manufacturing an empty route. */
export const parseGpx = (_xml: string) => err('GPX import is not available yet.');
/** Reserve a streaming activity input; unsupported FIT data is not consumed. */
export const parseFit = (_input: ReadableStream<Uint8Array>) =>
	err('FIT import is not available yet.');
/** Refuse FIT export before reading records so callers cannot mistake an empty file for success. */
export const encodeFit = (_records: AsyncIterable<unknown>) =>
	err('FIT export is not available yet.');
/** Keep unavailable archive ingestion distinct from a valid archive with no activities. */
export const readZip = (_input: ReadableStream<Uint8Array>) =>
	err('ZIP import is not available yet.');
/** Report archive export as unsupported without draining the caller's entry stream. */
export const writeZip = (_entries: AsyncIterable<unknown>) =>
	err('ZIP export is not available yet.');
