// SPDX-License-Identifier: Apache-2.0

/**
 * Tell a permission refusal apart from a transient lack of position. Gateways pass the
 * browser's own words: Chromium reports code 1 as "User denied Geolocation" and a
 * permissions-policy block names the policy, while timeouts and unavailable positions
 * (codes 3 and 2) say neither. A refusal will not resolve by waiting; the others may.
 */
export function isLocationRefusal(message: string): boolean {
	return /denied|NotAllowed|permission|blocked/i.test(message);
}
