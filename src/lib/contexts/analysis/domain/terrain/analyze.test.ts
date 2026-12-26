// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { analyzeTrackTerrain, MAX_TRACK_POINTS } from './analyze';
import { trackAlongLatitude, rampElevation } from './__fixtures__/tracks';

it('analyzes one track into its climbs, ungrouped without earlier climbs to compare', () => {
	const points = trackAlongLatitude({
		spacingM: 10,
		count: 561,
		elevation: rampElevation({ leadInM: 300, climbM: 5000, gradePercent: 6, startElevation: 100 })
	});
	const found = analyzeTrackTerrain(points);
	expect(found.ok && found.value.climbs).toHaveLength(1);
	expect(found).toMatchObject({ ok: true, value: { climbGroups: [], climbGroupMerges: [] } });
});

it('never invents a climb across a gap between outings', () => {
	// A 111 km "climb" of two metres does not clear the climb floor, so it is not one.
	const points = [
		{ lat: 0, lng: 0, elevation: 1 },
		{ lat: 0, lng: 1, elevation: 3 },
		null,
		{ lat: 0, lng: 2 }
	];
	const found = analyzeTrackTerrain(points);
	expect(found).toMatchObject({ ok: true, value: { climbs: [] } });
});

it('refuses a point stream longer than the parsers ceiling', () => {
	const found = analyzeTrackTerrain(
		new Array(MAX_TRACK_POINTS + 1).fill({ lat: 0, lng: 0, elevation: 0 })
	);
	expect(found).toEqual({ ok: false, error: 'This track is too long to analyze.' });
});
