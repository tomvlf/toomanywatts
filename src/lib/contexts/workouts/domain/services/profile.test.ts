// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { SPORTS } from '$lib/shared-kernel/sports';
import type { SwfItem, SwfWorkout, Workout } from '../model';
import { sampleSwfProfile, sampleWorkoutProfile } from './profile';

const duration = (value: number) => ({
	type: 'constant' as const,
	quantity: 'duration' as const,
	value
});
const percent = (value: number) => ({ percent: value, of: 'ftp' as const });

/** Ride with a warmup ramp, 2x(3 min at 100% / 90 s at 50%) and a cooldown: the canonical shape. */
const ride: SwfWorkout = {
	title: 'Repeats',
	sport: 'cycling',
	content: [
		{
			type: 'section',
			phase: 'warmup',
			content: [
				{
					type: 'step',
					volume: duration(600),
					intensity: { type: 'ramp', quantity: 'power', start: percent(50), end: percent(70) }
				}
			]
		},
		{
			type: 'section',
			phase: 'main',
			content: [
				{
					type: 'repeat',
					count: 2,
					content: [
						{
							type: 'step',
							effort: 'work',
							volume: duration(180),
							intensity: { type: 'constant', quantity: 'power', value: percent(100) }
						},
						{
							type: 'step',
							effort: 'rest',
							volume: duration(90),
							intensity: { type: 'constant', quantity: 'power', value: percent(50) }
						}
					]
				}
			]
		},
		{
			type: 'section',
			phase: 'cooldown',
			content: [
				{
					type: 'step',
					volume: duration(300),
					intensity: { type: 'constant', quantity: 'power', value: percent(40) }
				}
			]
		}
	]
};

it('samples a ride per second: ramp interpolation, repeated intervals and section phases', () => {
	const profile = sampleSwfProfile(ride);
	expect(profile).toMatchObject({ ok: true });
	if (!profile.ok) return;
	expect(profile.value.seconds).toBe(600 + 2 * (180 + 90) + 300);
	expect(profile.value.samples).toHaveLength(profile.value.seconds);
	expect(profile.value.segments.map((segment) => segment.phase)).toEqual([
		'warmup',
		'main',
		'main',
		'main',
		'main',
		'cooldown'
	]);
	// The ramp rises from just above 50% to just below 70%, half a second in from each edge.
	const ramp = profile.value.segments[0]!;
	expect(profile.value.samples[0]!.target.percent).toBeCloseTo(50 + (20 * 0.5) / 600, 6);
	expect(profile.value.samples[599]!.target.percent).toBeCloseTo(50 + (20 * 599.5) / 600, 6);
	expect(ramp.from.percent).toBeCloseTo(50 + (20 * 0.5) / 600, 6);
	expect(ramp.to.percent).toBeCloseTo(50 + (20 * 599.5) / 600, 6);
	// Intervals repeat exactly: 100% for 180 s and 50% for 90 s, twice.
	const values = profile.value.samples.slice(600).map((sample) => sample.target.percent);
	expect(values.filter((value) => value === 100)).toHaveLength(360);
	expect(values.filter((value) => value === 50)).toHaveLength(180);
	expect(profile.value.samples.at(-1)!.target.percent).toBe(40);
});

it('counts zones from the calibrated ride floors and exposes percent band edges', () => {
	const profile = sampleSwfProfile(ride);
	expect(profile).toMatchObject({ ok: true });
	if (!profile.ok) return;
	expect(profile.value.axis).toBe('percent');
	expect(profile.value.samples[601]!.zone).toBe(4); // 100% of FTP.
	expect(profile.value.samples[0]!.zone).toBe(1); // 50% warmup start.
	expect(profile.value.bands).toEqual([
		{ zone: 1, from: 0, to: 55 },
		{ zone: 2, from: 55, to: 76 },
		{ zone: 3, from: 76, to: 91 },
		{ zone: 4, from: 91, to: 106 },
		{ zone: 5, from: 106, to: 121 },
		{ zone: 6, from: 121, to: 151 },
		{ zone: 7, from: 151, to: null }
	]);
	// The threshold block segment carries the peak zone of its endpoints.
	expect(profile.value.segments[1]!.zone).toBe(4);
});

it('resolves absolute watts with a known FTP and keeps zones honest without one', () => {
	const watts: Workout = {
		id: 'w',
		name: 'Watts',
		sport: 'ride',
		steps: [{ minutes: 10, target: { kind: 'power', watts: 250 } }]
	};
	const noFtp = sampleWorkoutProfile(watts, SPORTS.ride);
	expect(noFtp).toMatchObject({ ok: true, value: { axis: 'watts' } });
	if (noFtp.ok) {
		expect(noFtp.value.samples[0]!.value).toBe(250);
		expect(noFtp.value.samples[0]!.zone).toBeNull(); // No FTP, no zone.
		expect(noFtp.value.bands).toEqual([]); // No threshold to place band edges.
	}
	const withFtp = sampleWorkoutProfile(watts, SPORTS.ride, { ftp: 250 });
	expect(withFtp).toMatchObject({ ok: true, value: { axis: 'watts' } });
	if (withFtp.ok) {
		expect(withFtp.value.samples[0]!.zone).toBe(4); // 250 W at FTP 250 is 100%.
		expect(withFtp.value.bands[3]).toEqual({ zone: 4, from: 227.5, to: 265 });
	}
});

it('preserves optional cadence as segment metadata', () => {
	const cadence: Workout = {
		id: 'cadence',
		name: 'Cadence intervals',
		sport: 'ride',
		steps: [
			{ minutes: 1, percent: 100, cadence: 105 },
			{ minutes: 1, percent: 55 }
		]
	};
	const profile = sampleWorkoutProfile(cadence, SPORTS.ride);
	expect(profile).toMatchObject({ ok: true });
	if (!profile.ok) return;
	expect(profile.value.segments[0]).toMatchObject({ cadence: 105 });
	expect(profile.value.segments[1]).toMatchObject({ cadence: null });
});

it('keeps relative ride targets as % of threshold when no FTP is known', () => {
	const cadence: Workout = {
		id: 'cadence',
		name: 'Cadence ladder',
		sport: 'ride',
		steps: [
			{ minutes: 5, percent: 50 },
			{ minutes: 5, percent: 75 }
		]
	};
	const profile = sampleWorkoutProfile(cadence, SPORTS.ride, { ftp: 250 });
	expect(profile).toMatchObject({ ok: true, value: { axis: 'watts' } });
	if (profile.ok) {
		expect(profile.value.samples[0]!.value).toBe(125); // 50% of 250 W.
		expect(profile.value.samples[300]!.value).toBe(187.5);
	}
	const relative = sampleWorkoutProfile(cadence, SPORTS.ride);
	expect(relative).toMatchObject({ ok: true, value: { axis: 'percent' } });
	if (relative.ok) expect(relative.value.samples[0]!.value).toBe(50);
});

it('runs on the pace axis inverted per kilometre and zones relative speed on the percent axis', () => {
	const run: Workout = {
		id: 'r',
		name: 'Tempo run',
		sport: 'run',
		steps: [
			{ minutes: 10, target: { kind: 'pace', min: 240, max: 300 } },
			{ minutes: 5, target: { kind: 'hr', min: 150, max: 170 } }
		]
	};
	const profile = sampleWorkoutProfile(run, SPORTS.run);
	expect(profile).toMatchObject({ ok: true, value: { axis: 'pace' } });
	if (!profile.ok) return;
	// The pace range prescribes its midpoint in the stored unit: 4:30 min/km.
	expect(profile.value.samples[0]!.target.pace).toBe(270);
	expect(profile.value.samples[0]!.value).toBe(270);
	expect(profile.value.samples[0]!.zone).toBeNull(); // No threshold pace, no zone.
	// The HR range prescribes its midpoint; on the pace axis it stays an honest gap.
	expect(profile.value.samples[600]!.target.hr).toBe(160);
	expect(profile.value.samples[600]!.value).toBeNull();
	expect(profile.value.bands).toEqual([]);

	const legacy = sampleWorkoutProfile(
		{ id: 'tempo', name: 'Tempo repeats', sport: 'run', steps: [{ minutes: 8, percent: 85 }] },
		SPORTS.run
	);
	expect(legacy).toMatchObject({ ok: true, value: { axis: 'percent' } });
	if (legacy.ok) {
		expect(legacy.value.samples[0]!.zone).toBe(2); // 85% over the 78% floor.
		expect(legacy.value.bands[1]).toEqual({ zone: 2, from: 78, to: 88 });
	}
});

it('samples absolute SWF speeds as seconds per km and interpolates pace ramps in pace units', () => {
	const run: SwfWorkout = {
		title: 'Speed run',
		sport: 'running',
		content: [
			{
				type: 'step',
				volume: duration(60),
				intensity: { type: 'constant', quantity: 'speed', value: 4 }
			},
			{
				type: 'step',
				volume: duration(60),
				intensity: { type: 'ramp', quantity: 'speed', start: 3, end: 5 }
			}
		]
	};
	const profile = sampleSwfProfile(run);
	expect(profile).toMatchObject({ ok: true, value: { axis: 'pace' } });
	if (!profile.ok) return;
	expect(profile.value.samples[0]!.target.pace).toBe(250); // 4 m/s.
	// The ramp speeds up from 3 to 5 m/s, so seconds per km fall from 333.3 towards 200.
	const from = 1000 / 3;
	const to = 1000 / 5;
	expect(profile.value.samples[60]!.target.pace).toBeCloseTo(from + ((to - from) * 0.5) / 60, 6);
	expect(profile.value.samples[119]!.target.pace).toBeCloseTo(from + ((to - from) * 59.5) / 60, 6);
});

it('keeps uninterpretable prescriptions unprescribed instead of approximating them', () => {
	const mixed: SwfWorkout = {
		title: 'Mixed',
		sport: 'cycling',
		content: [
			{
				type: 'step',
				volume: duration(10),
				// A ramp from a relative to an absolute endpoint has no honest interpolation.
				intensity: { type: 'ramp', quantity: 'power', start: percent(50), end: 200 }
			},
			{
				type: 'step',
				volume: duration(10),
				intensity: {
					type: 'constant',
					quantity: 'heart_rate',
					value: { percent: 80, of: 'threshold' }
				}
			},
			{
				type: 'step',
				volume: duration(10),
				intensity: { type: 'constant', quantity: 'rpe_cr10', value: 5 }
			},
			{
				type: 'step',
				volume: duration(10),
				intensity: { type: 'constant', quantity: 'speed', value: 3 } // Speed does not drive a ride.
			}
		]
	};
	const profile = sampleSwfProfile(mixed);
	expect(profile).toMatchObject({ ok: true });
	if (!profile.ok) return;
	for (const sample of profile.value.samples) {
		expect(sample.value).toBeNull();
		expect(sample.zone).toBeNull();
	}
	expect(profile.value.segments.every((segment) => segment.zone === null)).toBe(true);
});

it('reports structural problems instead of sampling a broken workout', () => {
	const of = (content: SwfItem[]): SwfWorkout => ({ title: 'x', sport: 'cycling', content });
	const timed = { type: 'step' as const, volume: duration(10) };
	expect(
		sampleSwfProfile(
			of([{ type: 'step', volume: { type: 'constant', quantity: 'distance', value: 1000 } }])
		)
	).toMatchObject({ ok: false, error: 'Distance steps are only available for swimming.' });
	expect(sampleSwfProfile(of([{ type: 'step' }]))).toMatchObject({
		ok: false,
		error: 'Workout has no timed steps.'
	});
	expect(sampleSwfProfile(of([{ type: 'step', volume: duration(0) }]))).toMatchObject({
		ok: false,
		error: 'Step durations must be greater than zero.'
	});
	expect(
		sampleSwfProfile({ title: 'x', sport: 'skating' as 'cycling', content: [] })
	).toMatchObject({
		ok: false,
		error: 'Unsupported sport: skating'
	});
	for (const count of [0, 101]) {
		expect(sampleSwfProfile(of([{ type: 'repeat', count, content: [timed] }]))).toMatchObject({
			ok: false,
			error: 'Repeat counts must be whole numbers between 1 and 100.'
		});
	}
	// Five nested sections exceed the interchange depth limit of four.
	const deep = of([]);
	let node = deep as unknown as { content: unknown[] };
	for (let i = 0; i < 5; i++) {
		node.content = [{ type: 'section', phase: 'main', content: [timed] }];
		node = node.content[0] as unknown as { content: unknown[] };
	}
	expect(sampleSwfProfile(deep)).toMatchObject({
		ok: false,
		error: 'Workout structure is nested too deeply.'
	});
});

it('keeps the distance and rest of stored swim steps in the profile segments', () => {
	const profile = sampleWorkoutProfile(
		{
			id: 'swim',
			name: 'Swim',
			sport: 'swim',
			steps: [
				{ metres: 400, percent: 80, restSeconds: 60 },
				{ metres: 200, percent: 100 }
			]
		},
		SPORTS.swim,
		{ ftp: null, paceSeconds: 1000 }
	);
	expect(profile).toMatchObject({
		ok: true,
		value: {
			seconds: 760,
			segments: [
				{ start: 0, end: 500, metres: 400, rest: false },
				{ start: 500, end: 560, metres: null, rest: true },
				{ start: 560, end: 760, metres: 200, rest: false }
			]
		}
	});
});

it('falls back to the heart-rate axis when only heart-rate targets are prescribed', () => {
	const profile = sampleWorkoutProfile(
		{
			id: 'h',
			name: 'Hills',
			sport: 'run',
			steps: [{ minutes: 5, target: { kind: 'hr', min: 140, max: 160 } }]
		},
		SPORTS.run
	);
	expect(profile).toMatchObject({ ok: true, value: { axis: 'hr' } });
	if (profile.ok) {
		expect(profile.value.samples[0]!.value).toBe(150);
		expect(profile.value.samples[0]!.zone).toBeNull();
	}
});

it('rejects invalid stored steps and rounds fractional minutes to whole seconds', () => {
	const sport = SPORTS.ride;
	const invalid = (steps: unknown[]) =>
		sampleWorkoutProfile({ id: 'x', name: 'x', sport: 'ride', steps: steps as never }, sport);
	expect(invalid([{ minutes: 0, percent: 50 }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('invalid duration')
	});
	expect(invalid([{ minutes: 5, percent: 0 }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('positive % of threshold')
	});
	expect(
		invalid([{ minutes: 5, percent: 50, target: { kind: 'power', watts: 100 } }])
	).toMatchObject({
		ok: false,
		error: expect.stringContaining('Choose one target')
	});
	expect(invalid([{ minutes: 5 }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('Choose one target')
	});
	expect(invalid([{ minutes: 5, target: { kind: 'power', watts: 1.5 } }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('positive whole watts')
	});
	expect(invalid([{ minutes: 5, target: { kind: 'pace', min: 320, max: 300 } }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('fastest first')
	});
	expect(invalid([{ minutes: 5, target: { kind: 'hr', min: 170, max: 150 } }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('lowest first')
	});
	expect(invalid([{ minutes: 5, target: { kind: 'slope' as 'power', value: 1 } }])).toMatchObject({
		ok: false,
		error: expect.stringContaining('Unsupported target')
	});
	// A half-minute step is 30 samples; a step shorter than a second still holds one sample.
	const short = sampleWorkoutProfile(
		{ id: 'x', name: 'x', sport: 'ride', steps: [{ minutes: 0.5, percent: 60 }] },
		sport
	);
	expect(short).toMatchObject({ ok: true, value: { seconds: 30 } });
	const tiny = sampleWorkoutProfile(
		{ id: 'x', name: 'x', sport: 'ride', steps: [{ minutes: 0.001, percent: 60 }] },
		sport
	);
	expect(tiny).toMatchObject({ ok: true, value: { seconds: 1 } });
});

it('draws a rowing workout in watts of its own FTP, without the zones of a bike', () => {
	const rowing = sampleSwfProfile({ ...ride, sport: 'rowing' }, { ftp: 200 });
	const riding = sampleSwfProfile(ride, { ftp: 200 });
	if (!rowing.ok || !riding.ok) throw new Error('no profile');
	expect(rowing.value.seconds).toBe(riding.value.seconds);
	expect(rowing.value.segments.map(({ from }) => from)).toEqual(
		riding.value.segments.map(({ from }) => from)
	);
	expect(rowing.value.segments.every(({ zone }) => zone === null)).toBe(true);
	expect(riding.value.segments.some(({ zone }) => zone !== null)).toBe(true);
	const own = sampleWorkoutProfile(
		{ id: 'r', name: 'r', sport: 'row', steps: [{ minutes: 10, percent: 80 }] },
		SPORTS.row,
		{ ftp: 200 }
	);
	expect(own).toMatchObject({ ok: true, value: { seconds: 600, segments: [{ zone: null }] } });
});

it('draws a swim step in metres only with a steady speed', () => {
	const swim = (intensity?: unknown) =>
		sampleSwfProfile({
			title: 'x',
			sport: 'swimming',
			content: [
				{
					type: 'step',
					volume: { type: 'constant', quantity: 'distance', value: 100 },
					...(intensity ? { intensity } : {})
				} as SwfItem
			]
		});
	const wanted = 'Swim distance steps need a constant or range speed target.';
	expect(swim()).toMatchObject({ ok: false, error: wanted });
	expect(swim({ type: 'ramp', quantity: 'speed', start: 1, end: 2 })).toMatchObject({
		ok: false,
		error: wanted
	});
});
