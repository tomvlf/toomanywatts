// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ALL_SPORTS, heatmapInputHash, isHeatmapSport, tracksOfSport } from './heatmap';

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
});

it('gives every GPS sport a heatmap, and one more for all of them together', () => {
	expect(['ride', 'run', 'swim', 'curling'].map((sport) => isHeatmapSport(sport))).toEqual([
		true,
		true,
		true,
		false
	]);
	const tracks = ['ride', 'run', 'swim', 'curling'].map((sport) => ({ sport }));
	expect(tracksOfSport(tracks, 'run')).toEqual([{ sport: 'run' }]);
	expect(tracksOfSport(tracks, ALL_SPORTS)).toEqual([
		{ sport: 'ride' },
		{ sport: 'run' },
		{ sport: 'swim' }
	]);
});
