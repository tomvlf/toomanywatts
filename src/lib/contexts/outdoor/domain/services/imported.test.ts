// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { FitImportSample } from './imported';
import { importedFromFit, importedFromGpx } from './imported';

const start = Date.parse('2026-01-01T10:00:00Z');

const sample = (at: number, overrides: Partial<FitImportSample> = {}): FitImportSample => ({
	at,
	power: 200,
	hr: 130,
	cadence: 90,
	speed: 8,
	lat: 51,
	lng: 4,
	alt: 12,
	...overrides
});

describe('imported activity normalization', () => {
	it('normalizes FIT samples and splits GPS segments at position gaps', () => {
		const entry = importedFromFit('activities/1.fit.gz', 'ride', {
			startedAt: start,
			samples: [
				sample(start),
				sample(start + 1000, { lat: 51.0001, lng: 4.0002, alt: 13 }),
				sample(start + 2000, { lat: null, lng: null, alt: null, power: null }),
				sample(start + 3000, { lat: null, lng: null, alt: null }),
				sample(start + 4000, { lat: 51.0004, lng: 4.0005, speed: null })
			]
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity).toEqual({
			filename: 'activities/1.fit.gz',
			sport: 'ride',
			startedAt: start,
			endedAt: start + 4000,
			samples: [
				{ at: start, power: 200, speedMps: 8, grade: null, hr: 130, cadence: 90 },
				{ at: start + 1000, power: 200, speedMps: 8, grade: null, hr: 130, cadence: 90 },
				{ at: start + 2000, power: null, speedMps: 8, grade: null, hr: 130, cadence: 90 },
				{ at: start + 3000, power: 200, speedMps: 8, grade: null, hr: 130, cadence: 90 },
				{ at: start + 4000, power: 200, speedMps: null, grade: null, hr: 130, cadence: 90 }
			],
			twentyMinuteWatts: null,
			segments: [
				{
					points: [
						{
							lat: 51,
							lng: 4,
							at: start,
							elevation: 12,
							accuracy: null,
							speedMps: 8,
							paused: false,
							grade: null
						},
						{
							lat: 51.0001,
							lng: 4.0002,
							at: start + 1000,
							elevation: 13,
							accuracy: null,
							speedMps: 8,
							paused: false,
							grade: null
						}
					]
				},
				{
					points: [
						{
							lat: 51.0004,
							lng: 4.0005,
							at: start + 4000,
							elevation: 12,
							accuracy: null,
							speedMps: null,
							paused: false,
							grade: null
						}
					]
				}
			]
		});
	});

	it('falls back to the first sample when the FIT session has no start time', () => {
		const entry = importedFromFit('a.fit', 'run', {
			startedAt: null,
			samples: [sample(start + 5000, { lat: null, lng: null })]
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity.startedAt).toBe(start + 5000);
		expect(entry.activity.segments).toEqual([]);
	});

	it('refuses an empty FIT activity instead of storing nothing as something', () => {
		expect(importedFromFit('a.fit', 'ride', { startedAt: start, samples: [] })).toEqual({
			ok: false,
			kind: 'failed',
			filename: 'a.fit',
			reason: 'The FIT file has no samples.'
		});
	});

	it('normalizes a GPX path to timestamped segments without inventing samples', () => {
		const entry = importedFromGpx('activities/2.gpx', 'ride', {
			segments: [
				[
					{ lat: 51, lng: 4, alt: 12, time: start },
					{ lat: 51.0001, lng: 4.0002, alt: null, time: start + 1000 }
				],
				[{ lat: 51.0003, lng: 4.0004, alt: 14, time: start + 3000 }]
			]
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity).toEqual({
			filename: 'activities/2.gpx',
			sport: 'ride',
			startedAt: start,
			endedAt: start + 3000,
			samples: [],
			twentyMinuteWatts: null,
			segments: [
				{
					points: [
						{
							lat: 51,
							lng: 4,
							at: start,
							elevation: 12,
							accuracy: null,
							speedMps: null,
							paused: false,
							grade: null
						},
						{
							lat: 51.0001,
							lng: 4.0002,
							at: start + 1000,
							elevation: null,
							accuracy: null,
							speedMps: null,
							paused: false,
							grade: null
						}
					]
				},
				{
					points: [
						{
							lat: 51.0003,
							lng: 4.0004,
							at: start + 3000,
							elevation: 14,
							accuracy: null,
							speedMps: null,
							paused: false,
							grade: null
						}
					]
				}
			]
		});
	});

	it('gives a GPX run its speed from the path, so its pace and load can be worked out', () => {
		// 3 m/s north, first a minute without a heart rate strap and then, after a stop, once more.
		const piece = (from: number) =>
			Array.from({ length: 60 }, (_, i) => ({
				lat: 51 + ((from + i) * 3) / 111_195,
				lng: 4,
				alt: 12,
				time: start + (from + i) * 1000
			}));
		const route = { segments: [piece(0), piece(300)] };
		const entry = importedFromGpx('activities/2.gpx', 'run', route);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity.samples).toHaveLength(120);
		for (const { speedMps, hr, power } of entry.activity.samples) {
			expect(speedMps).toBeCloseTo(3, 1);
			expect([hr, power]).toEqual([null, null]);
		}
		// The stored path keeps only what the file said.
		expect(entry.activity.segments[0].points[5].speedMps).toBeNull();
		// A run without power has no best power.
		expect(entry.activity.twentyMinuteWatts).toBeNull();
		// A ride's load comes from power or heart rate; its path alone adds no samples.
		const ride = importedFromGpx('activities/2.gpx', 'ride', route);
		expect(ride.ok && ride.activity.samples).toEqual([]);
	});

	it('knows a row with positions was on the water, and one without them stays unnamed', () => {
		const onWater = importedFromFit('row.fit', 'row', {
			startedAt: start,
			samples: [sample(start), sample(start + 1000, { lat: 51.00003 })]
		});
		expect(onWater).toMatchObject({ ok: true, activity: { sport: 'row', kind: 'on-water' } });
		const machine = importedFromFit('machine.fit', 'row', {
			startedAt: start,
			samples: [sample(start, { lat: null, lng: null })]
		});
		expect(machine.ok && machine.activity).not.toHaveProperty('kind');
		const ride = importedFromFit('ride.fit', 'ride', {
			startedAt: start,
			samples: [sample(start)]
		});
		expect(ride.ok && ride.activity).not.toHaveProperty('kind');
	});

	it('gives a GPX row its speed from the path, because a rower reads a split', () => {
		const points = Array.from({ length: 20 }, (_, second) => ({
			lat: 51 + second * 0.000036,
			lng: 4,
			alt: null,
			time: start + second * 1000
		}));
		const row = importedFromGpx('row.gpx', 'row', { segments: [points] });
		if (!row.ok) throw new Error(row.reason);
		expect(row.activity.kind).toBe('on-water');
		// 0.000036 degrees of latitude is about 4 metres.
		expect(row.activity.samples[10]!.speedMps).toBeCloseTo(4, 1);
	});

	it('turns GPX extension readings into samples, never inventing speed or a repeated second', () => {
		const entry = importedFromGpx('activities/3.gpx', 'ride', {
			segments: [
				[
					{ lat: 51, lng: 4, alt: null, time: start, power: 200, hr: 140, cadence: 90 },
					{ lat: 51.0001, lng: 4.0001, alt: null, time: start + 1000, hr: 141 },
					{ lat: 51.0002, lng: 4.0002, alt: null, time: start + 1000, power: 999 }
				],
				[{ lat: 51.0003, lng: 4.0003, alt: null, time: start + 2000, power: 0 }]
			]
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity.samples).toEqual([
			{ at: start, power: 200, speedMps: null, grade: null, hr: 140, cadence: 90 },
			{ at: start + 1000, power: null, speedMps: null, grade: null, hr: 141, cadence: null },
			{ at: start + 2000, power: 0, speedMps: null, grade: null, hr: null, cadence: null }
		]);
		// Every position is still kept on the path, the repeated second included.
		expect(entry.activity.segments.map((segment) => segment.points.length)).toEqual([3, 1]);
	});

	it('refuses GPX points without a timestamp or paths without points', () => {
		expect(
			importedFromGpx('a.gpx', 'ride', {
				segments: [
					[
						{ lat: 51, lng: 4, alt: null, time: start },
						{ lat: 51.0001, lng: 4.0002, alt: null, time: null }
					]
				]
			})
		).toEqual({
			ok: false,
			kind: 'failed',
			filename: 'a.gpx',
			reason: 'The GPX file has track points without timestamps in segment 1.'
		});
		expect(importedFromGpx('a.gpx', 'ride', { segments: [] })).toEqual({
			ok: false,
			kind: 'failed',
			filename: 'a.gpx',
			reason: 'The GPX file has no track points.'
		});
	});
});

it('carries the 20-minute best power, also from a sparse file, and none when the file is too short', () => {
	const sample = (i: number, power: number | null) => ({
		at: start + i * 1000,
		power,
		hr: null,
		cadence: null,
		speed: null,
		lat: null,
		lng: null,
		alt: null
	});
	const steady = Array.from({ length: 1260 }, (_, i) => sample(i, i < 60 ? 100 : 250));
	const entry = importedFromFit('a.fit', 'ride', { startedAt: start, samples: steady });
	expect(entry.ok && entry.activity.twentyMinuteWatts).toBe(250);
	// Smart recording: each reading stands for the two seconds since the last one.
	const sparse = Array.from({ length: 1300 }, (_, i) => ({ ...sample(i * 2, 250) }));
	const smart = importedFromFit('b.fit', 'ride', { startedAt: start, samples: sparse });
	expect(smart.ok && smart.activity.twentyMinuteWatts).toBe(250);
	const none = importedFromFit('c.fit', 'ride', {
		startedAt: start,
		samples: steady.slice(0, 1199)
	});
	expect(none.ok && none.activity.twentyMinuteWatts).toBeNull();
});

it('reads a heart rate of 0 as a strap that lost contact, not as a measurement', () => {
	const fit = importedFromFit('a.fit', 'ride', {
		startedAt: start,
		samples: [sample(start, { hr: 0 }), sample(start + 1000, { hr: 140 })]
	});
	const point = (time: number, hr: number) => ({ lat: 1, lng: 2, alt: 3, time, hr });
	const gpx = importedFromGpx('a.gpx', 'ride', {
		segments: [[point(start, 0), point(start + 1000, 140)]]
	});
	for (const entry of [fit, gpx])
		expect(entry.ok && entry.activity.samples.map(({ hr }) => hr)).toEqual([null, 140]);
});

describe('swim import', () => {
	const length = (at: number, seconds: number, metres: number, rest = false) => ({
		startedAt: start + at * 1000,
		endedAt: start + (at + seconds) * 1000,
		seconds,
		metres: rest ? 0 : metres,
		strokes: null,
		rest
	});

	it('synthesizes average speed per pool length and keeps rest unmeasured', () => {
		const lengths = [
			length(0, 50, 100),
			length(50, 50, 100),
			length(100, 30, 0, true),
			length(130, 100, 100)
		];
		const entry = importedFromFit('pool.fit', 'swim', {
			startedAt: start,
			samples: [],
			poolLength: 100,
			lengths,
			distanceM: 300,
			durationSeconds: 230
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity.startedAt).toBe(start);
		expect(entry.activity.endedAt).toBe(start + 230_000);
		expect(entry.activity.samples).toHaveLength(230);
		expect(entry.activity.samples[0].speedMps).toBe(2);
		expect(entry.activity.samples[100].speedMps).toBeNull();
		expect(entry.activity.samples[130].speedMps).toBe(1);
		expect(entry.activity.samples.filter((sample) => sample.speedMps === null)).toHaveLength(30);
		expect(entry.activity.swim).toMatchObject({ poolLength: 100, distanceM: 300, lengths });
		expect(entry.activity.segments).toEqual([]);
	});

	it('uses session distance and duration when lengths are absent', () => {
		const entry = importedFromFit('session.fit', 'swim', {
			startedAt: start,
			samples: [],
			poolLength: 25,
			distanceM: 1000,
			durationSeconds: 600
		});
		expect(entry.ok).toBe(true);
		if (!entry.ok) throw new Error(entry.reason);
		expect(entry.activity.samples).toHaveLength(600);
		expect(entry.activity.samples[0].speedMps).toBeCloseTo(1000 / 600);
		expect(entry.activity.endedAt).toBe(start + 600_000);
		expect(entry.activity.swim?.lengths).toEqual([]);
	});

	it('reads a watch that rounds its times, and passes over lengths it cannot use', () => {
		const entry = importedFromFit('rounded.fit', 'swim', {
			startedAt: start,
			samples: [],
			poolLength: 25,
			lengths: [
				{ ...length(0, 20.4, 25), endedAt: start + 21_000 },
				// Starts a second before the one before it ended.
				length(20, 20, 25),
				{ ...length(0, 0, 25), startedAt: null, endedAt: null, seconds: null },
				{ ...length(0, 10, 0, true), startedAt: null, endedAt: null },
				{ ...length(0, 25, 25), startedAt: null, endedAt: null }
			]
		});
		if (!entry.ok) throw new Error(entry.reason);
		const speeds = entry.activity.samples.map(({ speedMps }) => speedMps);
		expect(speeds).toHaveLength(75);
		expect(speeds[0]).toBeCloseTo(25 / 20.4);
		expect(speeds[20]).toBe(1.25);
		expect(speeds[45]).toBeNull();
		expect(speeds[74]).toBe(1);
		expect(entry.activity.samples.every(({ at }, index) => at === start + index * 1000)).toBe(true);
	});

	it('gives the heart rate records of a pool watch the speed of their length', () => {
		const records = Array.from({ length: 130 }, (_, second) =>
			sample(start + second * 1000, { speed: null, lat: null, lng: null, power: null })
		);
		const lengths = [length(0, 50, 100), length(50, 30, 0, true), length(80, 50, 50)];
		const entry = importedFromFit('hr.fit', 'swim', {
			startedAt: start,
			samples: records,
			poolLength: 50,
			lengths
		});
		if (!entry.ok) throw new Error(entry.reason);
		const at = (second: number) => entry.activity.samples[second];
		expect(at(0)).toMatchObject({ speedMps: 2, hr: 130 });
		expect(at(60)).toMatchObject({ speedMps: null, hr: 130 });
		expect(at(129)).toMatchObject({ speedMps: 1, hr: 130 });
	});

	it('keeps the speed of a watch that measured it, and no swim parts on a ride', () => {
		const own = importedFromFit('own.fit', 'swim', {
			startedAt: start,
			samples: [sample(start, { speed: 1.5 })],
			lengths: [length(0, 50, 100)]
		});
		expect(own.ok && own.activity.samples[0].speedMps).toBe(1.5);
		const ride = importedFromFit('ride.fit', 'ride', {
			startedAt: start,
			samples: [sample(start)],
			distanceM: 8
		});
		expect(ride.ok && ride.activity).not.toHaveProperty('swim');
	});

	it('refuses a swim of more than a day, such as a damaged file', () => {
		expect(
			importedFromFit('long.fit', 'swim', {
				startedAt: start,
				samples: [],
				distanceM: 1000,
				durationSeconds: 4_000_000
			})
		).toMatchObject({ ok: false, kind: 'failed' });
	});

	it('refuses a swim without measurable time or distance', () => {
		expect(
			importedFromFit('empty.fit', 'swim', {
				startedAt: start,
				samples: [],
				poolLength: 25
			})
		).toMatchObject({ ok: false, kind: 'failed' });
	});
});

it('refuses a swim whose lengths never say when it began', () => {
	expect(
		importedFromFit('timeless.fit', 'swim', {
			startedAt: null,
			samples: [],
			poolLength: 25,
			lengths: [
				{ startedAt: null, endedAt: null, seconds: 30, metres: 25, strokes: null, rest: false }
			]
		})
	).toMatchObject({ ok: false, reason: 'The swim has no start time.' });
});
