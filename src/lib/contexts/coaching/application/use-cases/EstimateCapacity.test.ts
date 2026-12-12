// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EstimateCapacity, type EstimateCapacityInput } from './EstimateCapacity';

const input: EstimateCapacityInput = {
	effort: null,
	ramp: null,
	volume: { requestedMinutes: 300, availableMinutes: 240, recentWeeklyMinutes: null }
};

it.each([
	['ramp', 60, 300, 225],
	['ramp-lite', 60, 240, 180],
	['twenty-minute', 1200, 250, 238],
	['eight-minute', 480, 260, 234]
] as const)(
	'estimates %s from the best continuous measured interval',
	(method, seconds, watts, ftp) => {
		const request = {
			...input,
			effort: { method, powerWatts: [0, ...Array<number>(seconds).fill(watts), 0] }
		};
		const answer = EstimateCapacity(request);
		expect(answer).toMatchObject({
			ok: true,
			value: { ftp: { method, seconds, bestMeanWatts: watts, watts: ftp } }
		});
		expect(EstimateCapacity(request)).toEqual(answer);
	}
);

it('does not stitch across a missing sample or mistake measured coasting for missing power', () => {
	const steady = Array<number>(59).fill(300);
	const estimate = (powerWatts: ReadonlyArray<number | null>) =>
		EstimateCapacity({ ...input, effort: { method: 'ramp', powerWatts } });
	expect(estimate([...steady, null, ...steady])).toMatchObject({ ok: true, value: { ftp: null } });
	expect(estimate([...steady, 0])).toMatchObject({ ok: true, value: { ftp: { watts: 221 } } });
	expect(estimate([...steady, 0, null, ...steady, 300])).toMatchObject({
		ok: true,
		value: { ftp: { watts: 225 } }
	});
});

it.each([
	['ramp', 130, [115, 130]],
	['ramp-lite', 130, [115, 123, 130]]
] as const)(
	'builds a bounded %s protocol without clamping a step to the ceiling',
	(variant, maxTargetWatts, targets) => {
		const result = EstimateCapacity({
			...input,
			ramp: { variant, referenceFtpWatts: 250, maxTargetWatts }
		});
		expect(result).toMatchObject({
			ok: true,
			value: {
				ramp: targets.map((targetWatts, i) => ({
					kind: i === 0 ? 'warm-up' : 'effort',
					seconds: i === 0 ? 300 : 60,
					targetWatts
				}))
			}
		});
	}
);

it('ends at the scripted endpoint or the v1 hard ceiling, whichever comes first', () => {
	const preview = (referenceFtpWatts: number) =>
		EstimateCapacity({
			...input,
			ramp: { variant: 'ramp', referenceFtpWatts, maxTargetWatts: 3000 }
		});
	const full = preview(250);
	expect(full.ok && full.value.ramp).toHaveLength(27);
	expect(full.ok && full.value.ramp?.at(-1)?.targetWatts).toBe(505);
	const capped = preview(1000);
	expect(capped.ok && capped.value.ramp).toHaveLength(26);
	expect(capped.ok && capped.value.ramp?.at(-1)?.targetWatts).toBe(1960);
});

it('reports calendar and observed-volume gaps separately, preserving missing FTP and history', () => {
	const unknown = EstimateCapacity({
		...input,
		ramp: { variant: 'ramp', referenceFtpWatts: null, maxTargetWatts: 500 }
	});
	expect(unknown).toMatchObject({
		ok: true,
		value: {
			ftp: null,
			ramp: null,
			volume: { calendarGapMinutes: 60, recentVolumeGapMinutes: null },
			appliedRules: expect.arrayContaining([
				expect.objectContaining({ id: 'recent-volume-unavailable' }),
				expect.objectContaining({ id: 'ramp-reference-unavailable' })
			])
		}
	});
	expect(
		EstimateCapacity({
			...input,
			volume: { requestedMinutes: 300, availableMinutes: 360, recentWeeklyMinutes: 180 }
		})
	).toMatchObject({
		ok: true,
		value: { volume: { calendarGapMinutes: 0, recentVolumeGapMinutes: 120 } }
	});
});

it.each([
	{ effort: { method: 'ramp', powerWatts: [250, Number.NaN] } },
	{ ramp: { variant: 'ramp', referenceFtpWatts: 250, maxTargetWatts: 120 } },
	{ volume: { ...input.volume, recentWeeklyMinutes: -1 } }
] satisfies Partial<EstimateCapacityInput>[])(
	'returns an explicit error for invalid inputs: %j',
	(overrides) => {
		expect(EstimateCapacity({ ...input, ...overrides })).toMatchObject({
			ok: false,
			error: expect.any(String)
		});
	}
);
