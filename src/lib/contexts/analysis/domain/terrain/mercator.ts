// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns places on the round world into places on a flat map, the way most web maps do.
 */

/** Tile edge in pixels; line tolerances are measured in these pixels. */
export const TILE_SIZE = 256;

/** The flat map ends here, in degrees: the poles do not fit on it. */
const MAX_LAT = 85.05112878;

/** Web Mercator normalised to the unit square: x east from -180°, y south from the top. */
export function mercator(lat: number, lng: number): [number, number] {
	const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
	const sin = Math.sin((clamped * Math.PI) / 180);
	return [lng / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
}

/**
 * Douglas-Peucker without recursion: the indices of the points to keep, first and last
 * always included. Distances are to the segment, not the infinite line.
 */
export function simplifyIndices(
	xs: ArrayLike<number>,
	ys: ArrayLike<number>,
	tolerance: number
): number[] {
	const n = xs.length;
	if (n <= 2) return Array.from({ length: n }, (_, i) => i);
	const keep = new Uint8Array(n);
	keep[0] = keep[n - 1] = 1;
	const tolerance2 = tolerance * tolerance;
	const stack = [0, n - 1];
	while (stack.length) {
		const last = stack.pop()!;
		const first = stack.pop()!;
		const ax = xs[first];
		const ay = ys[first];
		const dx = xs[last] - ax;
		const dy = ys[last] - ay;
		const length2 = dx * dx + dy * dy;
		let worst = -1;
		let worstAt = -1;
		for (let i = first + 1; i < last; i++) {
			let px = xs[i] - ax;
			let py = ys[i] - ay;
			if (length2 > 0) {
				const t = Math.max(0, Math.min(1, (px * dx + py * dy) / length2));
				px -= t * dx;
				py -= t * dy;
			}
			const distance2 = px * px + py * py;
			if (distance2 > worst) {
				worst = distance2;
				worstAt = i;
			}
		}
		if (worst > tolerance2) {
			keep[worstAt] = 1;
			stack.push(first, worstAt, worstAt, last);
		}
	}
	const kept: number[] = [];
	for (let i = 0; i < n; i++) if (keep[i]) kept.push(i);
	return kept;
}
