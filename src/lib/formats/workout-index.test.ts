// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { SwfItem, SwfWorkout } from './swf';
import { buildWorkoutIndex, calibrate } from './workout-index';

const step = (seconds: number, percent: number, effort?: 'rest'): SwfItem => ({
	type: 'step',
	...(effort && { effort }),
	volume: { type: 'constant', quantity: 'duration', value: seconds },
	intensity: { type: 'constant', quantity: 'power', value: { percent, of: 'ftp' } }
});
const ramp = (seconds: number, start: number, end: number): SwfItem => ({
	type: 'step',
	volume: { type: 'constant', quantity: 'duration', value: seconds },
	intensity: {
		type: 'ramp',
		quantity: 'power',
		start: { percent: start, of: 'ftp' },
		end: { percent: end, of: 'ftp' }
	}
});
const ride = (title: string, content: SwfItem[]): SwfWorkout => ({
	title,
	sport: 'cycling',
	content
});

const endurance = ride('Endurance 60', [step(3600, 65)]);
const sweetSpot = ride('Sweet spot 4x8', [
	{ type: 'section', phase: 'warmup', content: [ramp(600, 45, 75)] },
	{ type: 'repeat', count: 4, content: [step(480, 90), step(240, 55, 'rest')] },
	{ type: 'section', phase: 'cooldown', content: [ramp(600, 65, 40)] }
]);
const rampTest = ride(
	'Ramp',
	Array.from({ length: 14 }, (_, i) => step(60, 50 + i * 6))
);
const easyRun: SwfWorkout = {
	title: 'Easy run 45',
	sport: 'running',
	content: [
		{
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: 2700 },
			intensity: { type: 'constant', quantity: 'speed', value: { percent: 75, of: 'threshold' } }
		}
	]
};

describe('calibrate', () => {
	it('matches hand-computed load for 60 min steady endurance at 65% FTP', () => {
		const result = calibrate(endurance, 'endurance');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		// NP of a constant effort is the effort: IF 0.65, TSS = 1 h x 0.65^2 x 100 = 42.25.
		expect(result.value.durationMin).toBe(60);
		expect(result.value.if).toBeCloseTo(0.65, 3);
		expect(result.value.tssAtFtp).toBeCloseTo(42.25, 0);
		expect(result.value).toMatchObject({ difficulty: 'easy', emphasis: 'endurance' });
		expect(result.value.zones).toEqual([0, 3600, 0, 0, 0, 0, 0]);
	});

	it('classifies 4x8 sweet spot as hard sweet spot work', () => {
		const result = calibrate(sweetSpot, 'sweetspot');
		expect(result.ok && result.value).toMatchObject({
			durationMin: 68,
			difficulty: 'hard',
			emphasis: 'sweetspot'
		});
		// 90% FTP is the top of Coggan Z3 (76-90%).
		expect(result.ok && result.value.zones[2]).toBe(4 * 480);
		expect(result.ok && result.value.if).toBeGreaterThan(0.7);
	});

	it('detects a ramp test from its profile even outside the test category', () => {
		expect(calibrate(rampTest, 'vo2max')).toMatchObject({ ok: true, value: { emphasis: 'test' } });
		// A warmup that jumps into a VO2 effort is not a ramp test.
		const vo2 = ride('VO2', [ramp(600, 45, 75), step(300, 115), step(300, 50)]);
		expect(calibrate(vo2, 'vo2max')).toMatchObject({ ok: true, value: { emphasis: 'vo2' } });
	});

	it('uses rTSS for running from threshold speed', () => {
		const result = calibrate(easyRun, 'endurance');
		// 0.75 h x 0.75^2 x 100 = 42.19.
		expect(result.ok && result.value.tssAtFtp).toBeCloseTo(42.2, 1);
		expect(result.ok && result.value).toMatchObject({ if: 0.75, difficulty: 'easy' });
	});

	it('keeps load unknown when most of the session has no target', () => {
		const freeRide = ride('Free', [
			{ type: 'step', volume: { type: 'constant', quantity: 'duration', value: 3000 } },
			step(600, 70)
		]);
		expect(calibrate(freeRide, 'endurance')).toMatchObject({
			ok: true,
			value: { durationMin: 60, tssAtFtp: null, if: null, difficulty: null }
		});
	});

	it('refuses to time distance steps without a pace', () => {
		const distance = ride('Distance', [
			{ type: 'step', volume: { type: 'constant', quantity: 'distance', value: 1000 } }
		]);
		expect(calibrate(distance, 'endurance').ok).toBe(false);
	});
});

describe('buildWorkoutIndex', () => {
	it('builds sorted entries and category chunks deterministically', () => {
		const sources = [
			{ id: 'library:ss-4x8', category: 'sweetspot', workout: sweetSpot, tags: ['sweetspot'] },
			{ id: 'library:endurance-60', category: 'endurance', workout: endurance }
		];
		const first = buildWorkoutIndex(sources);
		expect(first).toEqual(buildWorkoutIndex([...sources].reverse()));
		expect(
			first.ok && first.value.entries.map((entry) => [entry.id, entry.sport, entry.loadMethod])
		).toEqual([
			['library:endurance-60', 'ride', 'powerTSS'],
			['library:ss-4x8', 'ride', 'powerTSS']
		]);
		expect(first.ok && Object.keys(first.value.chunks.sweetspot)).toEqual(['library:ss-4x8']);
	});

	it('rejects duplicate IDs and unknown categories', () => {
		const source = { id: 'library:endurance-60', category: 'endurance', workout: endurance };
		expect(buildWorkoutIndex([source, source])).toMatchObject({
			ok: false,
			error: expect.stringContaining('Duplicate')
		});
		expect(buildWorkoutIndex([{ ...source, category: 'gravel' }])).toMatchObject({
			ok: false,
			error: expect.stringContaining('Unknown category')
		});
		expect(buildWorkoutIndex([{ ...source, id: 'Endurance 60' }]).ok).toBe(false);
	});
});

it('calibrates a row against its own FTP like a ride, without the zones of a bike', () => {
	const row = (sport: SwfWorkout['sport']): SwfWorkout => ({
		title: 'Steady',
		sport,
		content: [
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 2400 },
				intensity: { type: 'constant', quantity: 'power', value: { percent: 65, of: 'ftp' } }
			}
		]
	});
	const rowed = calibrate(row('rowing'), 'endurance');
	const ridden = calibrate(row('cycling'), 'endurance');
	if (!rowed.ok || !ridden.ok) throw new Error('not calibrated');
	expect(rowed.value).toEqual({ ...ridden.value, zones: [] });
	expect(ridden.value.zones).not.toEqual([]);
	expect(
		buildWorkoutIndex([
			{ id: 'library:row-steady', category: 'endurance', workout: row('rowing') },
			{ id: 'library:ride-steady', category: 'endurance', workout: row('cycling') }
		])
	).toMatchObject({
		ok: true,
		// The same minutes in another sport are not a copy.
		value: {
			entries: [{ sport: 'ride' }, { sport: 'row', loadMethod: 'powerTSS', durationMin: 40 }]
		}
	});
});

describe('swimming calibration', () => {
	const distance = (metres: number, percent = 100): SwfItem => ({
		type: 'step',
		volume: { type: 'constant', quantity: 'distance', value: metres },
		intensity: {
			type: 'constant',
			quantity: 'speed',
			value: { percent, of: 'threshold' }
		}
	});
	const rest = (seconds: number): SwfItem => ({
		type: 'step',
		effort: 'rest',
		volume: { type: 'constant', quantity: 'duration', value: seconds }
	});
	const workout = (metres: number): SwfWorkout => ({
		title: `10 × ${metres} m`,
		sport: 'swimming',
		content: [{ type: 'repeat', count: 10, content: [distance(metres), rest(20)] }]
	});

	it('stores the three distance sums and leaves rest out of load', () => {
		const result = calibrate(workout(100), 'endurance');
		expect(result).toMatchObject({
			ok: true,
			value: {
				durationMin: null,
				distance: { timeNumerator: 1000, loadNumerator: 1000, restSeconds: 200 },
				tssAtFtp: null,
				if: 1,
				zones: []
			}
		});
	});

	it('keeps different distances and rest out of the copy identity', () => {
		const result = buildWorkoutIndex([
			{ id: 'library:swim-100', category: 'endurance', workout: workout(100) },
			{ id: 'library:swim-200', category: 'endurance', workout: workout(200) }
		]);
		expect(result.ok && result.value.entries.map((entry) => entry.copyOf ?? null)).toEqual([
			null,
			null
		]);
		expect(result.ok && result.value.entries.map((entry) => entry.title)).toEqual([
			'10 × 100 m',
			'10 × 200 m'
		]);
	});

	it('keeps an authored planning slot separate from the unknown duration', () => {
		const source = {
			id: 'library:swim-css-test',
			category: 'test',
			workout: workout(100),
			planningMinutes: 60
		};
		const result = buildWorkoutIndex([source]);
		expect(result).toMatchObject({
			ok: true,
			value: {
				entries: [{ planningMinutes: 60, durationMin: null, emphasis: 'test' }]
			}
		});
		expect(buildWorkoutIndex([{ ...source, planningMinutes: 0 }]).ok).toBe(false);
	});

	it('does not mistake a CSS pace workout for a test by its title alone', () => {
		const result = buildWorkoutIndex([
			{
				id: 'library:swim-css-pace',
				category: 'threshold',
				workout: { ...workout(100), title: 'CSS pace 8 × 100 m' }
			}
		]);
		expect(result).toMatchObject({
			ok: true,
			value: { entries: [{ emphasis: 'threshold', difficulty: 'hard' }] }
		});
	});
});
