// SPDX-License-Identifier: Apache-2.0
/** At most this many distinct background failures are listed at once; the newest stay. */
export const MAX_BACKGROUND_FAILURES = 3;

/** Add one failure to the shown list: a repeated cause moves to the end instead of doubling. */
export function addBackgroundFailure(shown: readonly string[], message: string): string[] {
	return [...shown.filter((item) => item !== message), message].slice(-MAX_BACKGROUND_FAILURES);
}
