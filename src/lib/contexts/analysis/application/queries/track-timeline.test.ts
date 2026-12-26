// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { timeline } from '../../domain/activity-streams/timeline';
import { rollup } from '$lib/contexts/outdoor/domain/services/rollup';
import { climbedBetween, metresAt, secondAtMetres, trackOnTimeline } from './track-timeline';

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

describe('what the GPS adds per bucket', () => {
	/** Due north at 10 m/s, up 5% for a minute, then level; a stop splits the track. */
	const north = (second: number, metres: number, elevation: number | null, paused = false) => ({
		...fix(second, elevation),
		lat: 50 + metres / 111_194.93,
		paused
	});
	const track = (segments: Track['segments']): Track => ({
		id: 't',
		sport: 'ride' as Track['sport'],
		startedAt: 100_000,
		status: 'saved',
		segments
	});
	const climb = Array.from({ length: 61 }, (_, i) => north(i, i * 10, 100 + i * 0.5));
	const level = Array.from({ length: 60 }, (_, i) => north(120 + i, 600 + i * 10, 130));
	const line = timeline(
		[...Array(61).keys(), ...Array.from({ length: 60 }, (_, i) => 120 + i)].map(sample),
		undefined,
		undefined,
		18
	);
	const joined = trackOnTimeline(track([{ points: climb }, { points: level }]), line);

	it('measures distance, climb, speed and grade without counting the stop', () => {
		const { progress } = joined;
		expect(metresAt(progress, 30)).toBeCloseTo(300, 0);
		expect(metresAt(progress, 90)).toBeCloseTo(600, 0);
		expect(climbedBetween(progress, 0, 60)).toBeCloseTo(30, 1);
		expect(climbedBetween(progress, 120, 179)).toBeCloseTo(0, 1);
		expect(joined.speed[1]).toBeCloseTo(36, 0);
		expect(joined.grade[2]).toBeCloseTo(5, 0);
		expect(joined.grade.at(-1)).toBeCloseTo(0, 0);
		// Half-way through the stop there is no fix: nothing to show, not zero.
		expect(joined.grade[9]).toBeNull();
		expect(joined.speed[9]).toBeNull();
	});

	it('finds the moment a distance was reached', () => {
		expect(secondAtMetres(joined.progress, 300)).toBeCloseTo(30, 0);
		expect(secondAtMetres(joined.progress, 700)).toBeCloseTo(130, 0);
		expect(secondAtMetres(joined.progress, 99_999)).toBe(179);
	});

	it('reports no climb and no grade without a measured altitude', () => {
		const flat = trackOnTimeline(
			track([{ points: climb.map((point) => ({ ...point, elevation: null })) }]),
			line
		);
		expect(climbedBetween(flat.progress, 0, 60)).toBeNull();
		expect(flat.grade.every((grade) => grade === null)).toBe(true);
	});

	it('answers an empty track with nothing instead of failing', () => {
		const empty = trackOnTimeline(track([{ points: [] }]), line);
		expect(metresAt(empty.progress, 10)).toBe(0);
		expect(secondAtMetres(empty.progress, 10)).toBe(0);
		expect(empty.positions.every((position) => position === null)).toBe(true);
	});
});

it('adds up the climb of the parts to the climb of the whole, without altitude noise', () => {
	// A flat hour whose altitude ripples by 0.8 m, then 100 s that climb 1 m every second.
	const points = Array.from({ length: 3700 }, (_, i) => ({
		lat: 51 + (i * 7) / 111_320,
		lng: 4,
		at: i * 1000,
		elevation: 20 + (i < 3600 ? 0.8 * Math.sin(i / 7) : i - 3600),
		paused: false,
		accuracy: 5,
		speedMps: 7
	}));
	const track = { id: 't', sport: 'ride', startedAt: 0, status: 'saved', segments: [{ points }] };
	const line = { startAt: 0, bucketSeconds: 10, x: Array.from({ length: 370 }, (_, i) => i * 10) };
	const { progress } = trackOnTimeline(track as never, line as never);
	expect(climbedBetween(progress, 0, 3600)).toBeLessThan(3);
	expect(climbedBetween(progress, 0, 3699)).toBeCloseTo(rollup(points as never).elevationGain, 6);
});
