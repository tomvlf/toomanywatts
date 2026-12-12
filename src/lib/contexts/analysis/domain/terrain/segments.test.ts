// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { segmentSpans, spanLengthM } from './segments';
import { trackAlongLatitude } from './__fixtures__/tracks';

describe('segmentSpans', () => {
	it('splits at gaps and drops spans without a second fix', () => {
		const points = [
			{ lat: 0, lng: 0 },
			{ lat: 0.0001, lng: 0 },
			null,
			{ lat: 1, lng: 0 },
			{ lat: 1.0001, lng: 0 },
			{ lat: 1.0002, lng: 0 },
			null,
			{ lat: 2, lng: 0 }
		];
		expect(segmentSpans(points)).toEqual([
			{ start: 0, end: 1 },
			{ start: 3, end: 5 }
		]);
		// A lone fix between two gaps is a place, not a span.
		const lonesome = [points[0], null, points[7], points[7]];
		expect(segmentSpans(lonesome)).toEqual([{ start: 2, end: 3 }]);
	});

	it('keeps spans together when only the altitude is missing', () => {
		const points = trackAlongLatitude({ spacingM: 10, count: 5, elevation: () => null });
		expect(segmentSpans(points)).toEqual([{ start: 0, end: 4 }]);
	});

	it('measures the surface length of one span without bridging its gap', () => {
		const points = [...trackAlongLatitude({ spacingM: 10, count: 5, elevation: () => 0 }), null];
		const spans = segmentSpans(points);
		expect(spans).toEqual([{ start: 0, end: 4 }]);
		expect(spanLengthM(points, spans[0])).toBeCloseTo(40, 5);
	});
});
