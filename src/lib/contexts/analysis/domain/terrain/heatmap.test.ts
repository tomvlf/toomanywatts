// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { heatmapCacheId, heatmapInputHash } from './heatmap';

describe('heatmapInputHash', () => {
	it('hashes the sorted id and point-count pairs, independent of read order', () => {
		expect(
			heatmapInputHash([
				{ id: 'a', points: 2 },
				{ id: 'b', points: 3 }
			])
		).toBe('d615e331');
		expect(
			heatmapInputHash([
				{ id: 'b', points: 3 },
				{ id: 'a', points: 2 }
			])
		).toBe('d615e331');
	});

	it('changes when a track is added or a track grows', () => {
		const base = heatmapInputHash([{ id: 'a', points: 2 }]);
		expect(heatmapInputHash([{ id: 'a', points: 3 }])).not.toBe(base);
		expect(
			heatmapInputHash([
				{ id: 'a', points: 2 },
				{ id: 'new', points: 0 }
			])
		).not.toBe(base);
	});

	it('builds the cache id from selection and input hash', () => {
		expect(heatmapCacheId({ sport: 'ride', resolution: 0.01 }, 'd615e331')).toBe(
			'0.01:ride:d615e331'
		);
	});
});
