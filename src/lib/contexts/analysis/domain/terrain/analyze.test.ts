// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { analyzeTrackTerrain, MAX_TRACK_POINTS } from './analyze';
import { trackAlongLatitude, rampElevation } from './__fixtures__/tracks';

it('analyzes one track into climbs, spans and matches against previously seen segments', () => {
	const points = trackAlongLatitude({
		spacingM: 10,
		count: 561,
		elevation: rampElevation({ leadInM: 300, climbM: 5000, gradePercent: 6, startElevation: 100 })
	});
	const known = [
		{ id: 'seg-known', points: points.slice(0, 101).map(({ lat, lng }) => ({ lat, lng })) }
	];
	const found = analyzeTrackTerrain(points, known);
	expect(found.ok).toBe(true);
	const value = found.ok ? found.value : null;
	expect(value?.spans).toEqual([{ start: 0, end: 560 }]);
	expect(value?.climbs).toHaveLength(1);
	expect(value?.matches).toEqual([{ id: 'seg-known', coverage: 1, hausdorffM: 0, span: 0 }]);
	// Without known segments the same track still analyzes, just without matches.
	const solo = analyzeTrackTerrain(points);
	expect(solo.ok && solo.value.matches).toEqual([]);
	expect(solo.ok && solo.value.climbs).toHaveLength(1);
});

it('keeps gaps as span boundaries instead of inventing a climb across outings', () => {
	// A 111 km "climb" of two metres does not clear the climb floor, so it is not one.
	const points = [
		{ lat: 0, lng: 0, elevation: 1 },
		{ lat: 0, lng: 1, elevation: 3 },
		null,
		{ lat: 0, lng: 2 }
	];
	const found = analyzeTrackTerrain(points);
	expect(found).toMatchObject({ ok: true, value: { climbs: [], spans: [{ start: 0, end: 1 }] } });
});

it('refuses a point stream longer than the parsers ceiling', () => {
	const found = analyzeTrackTerrain(
		new Array(MAX_TRACK_POINTS + 1).fill({ lat: 0, lng: 0, elevation: 0 })
	);
	expect(found).toEqual({ ok: false, error: 'This track is too long to analyze.' });
});
