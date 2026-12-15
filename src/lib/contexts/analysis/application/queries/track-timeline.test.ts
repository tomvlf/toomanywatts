// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { timeline } from '../../domain/activity-streams/timeline';
import { trackOnTimeline } from './track-timeline';

const fix = (second: number, elevation: number | null) => ({
	at: 100_000 + second * 1000,
	lat: 50 + second / 1000,
	lng: 4,
	elevation,
	accuracy: 5,
	speedMps: 8,
	paused: false,
	grade: null
});
const sample = (second: number) => ({
	at: 100_000 + second * 1000,
	power: 200,
	hr: null,
	cadence: null,
	speedMps: null,
	grade: null
});

it('places the nearest fix on each bucket and leaves a GPS gap empty', () => {
	const track: Track = {
		id: 't',
		sport: 'ride' as Track['sport'],
		startedAt: 100_000,
		status: 'saved',
		segments: [{ points: [fix(0, 10), fix(1, 11)] }, { points: [fix(30, null)] }]
	};
	const line = timeline(Array.from({ length: 31 }, (_, i) => sample(i)));
	const joined = trackOnTimeline(track, line);
	expect(joined.elevation.slice(0, 3)).toEqual([10, 11, 11]);
	expect(joined.positions[0]).toEqual({ lat: 50, lng: 4 });
	// Fifteen seconds from any fix: no dot, no elevation.
	expect(joined.positions[15]).toBeNull();
	expect(joined.elevation[15]).toBeNull();
	// A fix without altitude still places the dot.
	expect(joined.positions[30]).toEqual({ lat: 50.03, lng: 4 });
	expect(joined.elevation[30]).toBeNull();
});
