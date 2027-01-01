// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { encodeFit } from '$lib/formats/fit';
import { toFitActivity, uploadName, type UploadSource } from './upload';

const sample = (at: number, power: number | null = 200) => ({
	at,
	power,
	hr: 140,
	cadence: null,
	speedMps: 8
});
const source = (overrides: Partial<UploadSource> = {}): UploadSource => ({
	id: 'a1',
	sport: 'ride',
	startedAt: 1_000,
	simulated: false,
	samples: [sample(1_000), sample(2_000, null), sample(3_000), sample(9_000)],
	positions: [],
	...overrides
});

/** The sports today's FIT encoder carries. */
const FIT = ['ride', 'run'];

describe('toFitActivity', () => {
	it('keeps every reading and leaves missing ones null', () => {
		const result = toFitActivity(source(), FIT);
		expect(result.ok && result.value.samples[1]).toEqual({
			at: 2_000,
			power: null,
			hr: 140,
			cadence: null,
			speed: 8,
			lat: null,
			lng: null,
			alt: null
		});
		expect(result.ok && result.value).toMatchObject({ sport: 'ride', startedAt: 1_000, laps: [] });
	});

	it('takes the latest GPS point at most two seconds old, never a future or stale one', () => {
		const result = toFitActivity(
			source({
				positions: [
					{ at: 2_500, lat: 51.1, lng: 4.1, elevation: null },
					{ at: 900, lat: 51, lng: 4, elevation: 12 }
				]
			}),
			FIT
		);
		if (!result.ok) throw Error(result.error);
		expect(result.value.samples.map(({ lat, alt }) => [lat, alt])).toEqual([
			[51, 12],
			[51, 12],
			[51.1, null],
			[null, null]
		]);
	});

	it('writes whole seconds for a ride that starts at any millisecond', () => {
		const day = Date.UTC(2026, 11, 1);
		const result = toFitActivity(
			source({
				startedAt: day + 1_123,
				samples: [1_123, 2_004, 2_998, 4_001].map((at) => sample(day + at))
			}),
			FIT
		);
		expect(result).toMatchObject({
			value: {
				startedAt: day + 1_000,
				samples: [{ at: day + 1_000 }, { at: day + 2_000 }, { at: day + 4_000 }]
			}
		});
		expect(result.ok && encodeFit(result.value)).toMatchObject({ ok: true });
	});

	it('refuses simulated rides, other sports and empty activities', () => {
		expect(toFitActivity(source({ simulated: true }), FIT)).toEqual({
			ok: false,
			error: 'Simulated rides are not uploaded.'
		});
		expect(toFitActivity(source({ sport: 'curling' }), FIT)).toEqual({
			ok: false,
			error:
				"Activities in this sport can't be uploaded yet: the FIT file has no sport code for them."
		});
		expect(toFitActivity(source({ samples: [] }), FIT).ok).toBe(false);
		expect(toFitActivity(source({ typed: true }), FIT)).toEqual({
			ok: false,
			error: 'Typed activities are not uploaded.'
		});
	});

	it('uploads whatever sport the encoder can carry, and names a refused sport', () => {
		// A sport the FIT file gains a code for is uploaded with no change here.
		expect(toFitActivity(source({ sport: 'row' }), [...FIT, 'row']).ok).toBe(true);
		expect(toFitActivity(source({ sport: 'run' }), ['ride'])).toEqual({
			ok: false,
			error: "Runs can't be uploaded yet: the FIT file has no sport code for them."
		});
	});

	it('names an upload after its sport', () => {
		expect(uploadName('ride')).toBe('Too Many Watts ride');
		expect(uploadName('run')).toBe('Too Many Watts run');
		expect(uploadName('curling')).toBe('Too Many Watts activity');
	});
});
