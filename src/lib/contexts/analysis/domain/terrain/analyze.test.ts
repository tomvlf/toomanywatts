// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { analyzeTerrain, projectHeatmap } from './analyze';
it('limits climbs and uninterrupted segments to eligible sports but keeps both GPS heatmaps', () => {
	const points = [
		{ lat: 0, lng: 0, elevation: 1 },
		{ lat: 0, lng: 1, elevation: 3 },
		null,
		{ lat: 0, lng: 2 }
	];
	const heatmap = points.filter((p) => p).map((p) => ({ lat: p?.lat, lng: p?.lng }));
	expect(analyzeTerrain({ sport: 'run', points })).toEqual({ ok: true, value: { heatmap } });
	const spans = [{ start: 0, end: 1 }];
	const grid = projectHeatmap({ sport: 'run', points: [...points, points[0]] });
	expect(grid.ok && Math.max(...grid.value.counts)).toBe(2);
	expect(grid.ok && grid.value.total).toBe(4);
	expect(projectHeatmap({ sport: 'ride', points })).toMatchObject({
		value: { climbs: 1, segments: 1 }
	});
	expect(projectHeatmap({ sport: 'unknown', points }).ok).toBe(false);
	expect(analyzeTerrain({ sport: 'ride', points })).toEqual({
		ok: true,
		value: { heatmap, climbs: spans, segments: spans }
	});
});
