// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { MATCH_DEFAULTS, matchSegments } from './matchSegments';
import { eastDegrees, trackAlongLatitude } from './__fixtures__/tracks';

const kilometre = trackAlongLatitude({ spacingM: 10, count: 101, elevation: () => 0 }).map(
	({ lat, lng }) => ({ lat, lng })
);

describe('matchSegments', () => {
	it('matches an identical ride and a ride done in the opposite direction', () => {
		const known = [{ id: 'seg-1', points: kilometre }];
		expect(matchSegments(kilometre, known)).toEqual([
			{ id: 'seg-1', coverage: 1, hausdorffM: 0 }
		]);
		const reversed = [...kilometre].reverse();
		expect(matchSegments(reversed, known)[0].coverage).toBe(1);
	});

	it('matches a parallel ride within the threshold and rejects one too far away', () => {
		const offset10 = kilometre.map((p) => ({ ...p, lng: eastDegrees(10) }));
		const offset100 = kilometre.map((p) => ({ ...p, lng: eastDegrees(100) }));
		const known = [{ id: 'seg-1', points: kilometre }];
		const near = matchSegments(offset10, known);
		expect(near).toHaveLength(1);
		expect(near[0].coverage).toBe(1);
		expect(near[0].hausdorffM).toBeLessThanOrEqual(11);
		expect(matchSegments(offset100, known)).toEqual([]);
	});

	it('rejects partial overlaps even when every covered point is close', () => {
		// Only the first 450 m of the kilometre segment was ridden on this pass.
		const partial = kilometre.slice(0, 45);
		const known = [{ id: 'seg-1', points: kilometre }];
		expect(matchSegments(partial, known)).toEqual([]);
		// With a lowered bar the same ride matches: the threshold is the caller's call.
		expect(matchSegments(partial, known, { minOverlap: 0.4 })).toHaveLength(1);
	});

	it('matches a longer ride that covers the segment and continues past it', () => {
		const known = [{ id: 'seg-1', points: kilometre }];
		const longer = [
			...trackAlongLatitude({ spacingM: 10, count: 51, elevation: () => 0, lat: -0.005 }).map(
				({ lat, lng }) => ({ lat, lng })
			),
			...kilometre
		];
		const matches = matchSegments(longer, known);
		expect(matches).toHaveLength(1);
		expect(matches[0].coverage).toBe(1);
	});

	it('ignores degenerate known segments and reports the defaults', () => {
		expect(
			matchSegments(kilometre, [
				{ id: 'dot', points: [{ lat: 0, lng: 0 }] },
				{ id: 'empty', points: [] }
			])
		).toEqual([]);
		expect(MATCH_DEFAULTS).toEqual({ thresholdM: 30, minOverlap: 0.9 });
	});
});
