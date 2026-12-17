// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';

/**
 * The only origin this context contacts. The production CSP (`scripts/finalize.mjs`) admits it
 * in `connect-src`, and `tests/agentic/csp.test.ts` keeps the two in step.
 */
export const INTERVALS_ORIGIN = 'https://intervals.icu';
export const INTERVALS_API = `${INTERVALS_ORIGIN}/api/v1`;

/** Prefix of every external ID this app gives Intervals.icu, so a re-upload never duplicates. */
export const EXTERNAL_ID_PREFIX = 'toomanywatts:';

/** Stable Intervals.icu external ID for one local activity. */
export const externalId = (activityId: ID): string => `${EXTERNAL_ID_PREFIX}${activityId}`;

/** The local activity ID behind an external ID this app gave, or null for any other source. */
export function localActivityId(external: string | null | undefined): ID | null {
	if (!external?.startsWith(EXTERNAL_ID_PREFIX)) return null;
	const id = external.slice(EXTERNAL_ID_PREFIX.length);
	return id ? id : null;
}
