// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { parseZwo } from '$lib/formats/zwo';
import { encodeWorkoutFile, type ExportStep, type WorkoutExportDto } from './workout-file';

/** A ride workout DTO with the given steps and name. */
const ride = (steps: readonly ExportStep[], name = 'Test workout'): WorkoutExportDto => ({
	id: 'w1',
	name,
	sport: 'ride',
	steps
});

/** Percent-of-threshold steps, one of them carrying a cadence that the .zwo output drops. */
const percents = (): readonly ExportStep[] => [
	{ minutes: 10, kind: 'percent', percent: 50 },
	{ minutes: 3, kind: 'percent', percent: 88, cadence: 95 },
	{ minutes: 10, kind: 'percent', percent: 75 }
];

/** Absolute-watt steps of the same shape. */
const watts = (): readonly ExportStep[] => [
	{ minutes: 10, kind: 'power', watts: 150 },
	{ minutes: 3, kind: 'power', watts: 300 },
	{ minutes: 10, kind: 'power', watts: 200 }
];

/** Reads back the rows of a `[COURSE DATA]` section: cumulative minutes and watts. */
function parseErg(contents: string): { minutes: number; watts: number }[] {
	const lines = contents.split('\n');
	const data = lines.indexOf('[COURSE DATA]');
	const header = lines.indexOf('MINUTES WATTS', data);
	return lines
		.slice(header + 1)
		.filter((line) => line.trim())
		.map((line) => {
			const [minutes, watts] = line.trim().split(/\s+/);
			return { minutes: Number(minutes), watts: Number(watts) };
		});
}

/** Unwraps a successful file outcome, or fails the test. */
function fileOf(result: ReturnType<typeof encodeWorkoutFile>): { filename: string; contents: string } {
	if (!result.ok || !('filename' in result.value)) throw Error('expected an encoded file');
	return result.value;
}

describe('encodeWorkoutFile .zwo', () => {
	it('round-trips through parseZwo to the same seconds and percent/100 blocks', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(percents())));
		expect(filename).toBe('Test workout.zwo');
		const parsed = parseZwo(contents);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.value.name).toBe('Test workout');
		expect(parsed.value.blocks).toEqual([
			{ seconds: 600, fraction: 0.5 },
			{ seconds: 180, fraction: 0.88 },
			{ seconds: 600, fraction: 0.75 }
		]);
	});

	it('writes whole seconds and a four-decimal fraction, and omits cadence', () => {
		const { contents } = fileOf(
			encodeWorkoutFile(
				ride([
					{ minutes: 1.5, kind: 'percent', percent: 33.333, cadence: 90 },
					{ minutes: 2, kind: 'percent', percent: 100 }
				])
			)
		);
		expect(contents).toContain('<sportType>bike</sportType>');
		expect(contents).toContain('<SteadyState Duration="90" Power="0.3333"/>');
		expect(contents).toContain('<SteadyState Duration="120" Power="1"/>');
		expect(contents).not.toContain('Cadence');
	});

	it('escapes &, < and > in the name and still round-trips', () => {
		const name = 'A & B <C> "D"';
		const { contents } = fileOf(encodeWorkoutFile(ride(percents(), name)));
		expect(contents).toContain('<name>A &amp; B &lt;C&gt; "D"</name>');
		const parsed = parseZwo(contents);
		expect(parsed.ok && parsed.value.name).toBe(name);
	});

	it('sanitizes the file name but keeps the full name inside the file', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(percents(), 'Sweet/Spot: 4x8?')));
		expect(filename).toBe('Sweet_Spot_ 4x8_.zwo');
		expect(contents).toContain('<name>Sweet/Spot: 4x8?</name>');
	});
});

describe('encodeWorkoutFile .erg', () => {
	it('writes the documented dialect verbatim, unverified note included', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(watts(), 'Watts session')));
		expect(filename).toBe('Watts session.erg');
		expect(contents).toBe(
			[
				'[COURSE HEADER]',
				'NAME Watts session',
				'; Too Many Watts .erg dialect: UNVERIFIED against the real Intervals.icu API; plan step 3.3 verifies it.',
				'[COURSE DATA]',
				'MINUTES WATTS',
				'0.00 150',
				'10.00 300',
				'13.00 200',
				''
			].join('\n')
		);
	});

	it('parses back to the same cumulative minutes and watts, with no final zero row', () => {
		const { contents } = fileOf(encodeWorkoutFile(ride(watts())));
		const rows = parseErg(contents);
		expect(rows).toEqual([
			{ minutes: 0, watts: 150 },
			{ minutes: 10, watts: 300 },
			{ minutes: 13, watts: 200 }
		]);
		// The total is 23 minutes: no row at 23 with 0 watts may appear.
		expect(rows).toHaveLength(3);
		expect(rows.some((row) => row.minutes === 23)).toBe(false);
	});
});

describe('encodeWorkoutFile skips', () => {
	it('skips a run, and any other non-ride sport', () => {
		expect(encodeWorkoutFile({ ...ride(percents()), sport: 'run' })).toEqual({
			ok: true,
			value: { skip: 'Sport "run" has no workout-file encoder in v1.' }
		});
		expect(encodeWorkoutFile({ ...ride(percents()), sport: 'swim' })).toEqual({
			ok: true,
			value: { skip: 'Sport "swim" has no workout-file encoder in v1.' }
		});
	});

	it('skips a workout without a usable single-line name', () => {
		const reason = {
			ok: true,
			value: { skip: 'The workout has no usable single-line name, and a name is never fabricated.' }
		};
		expect(encodeWorkoutFile(ride(percents(), '  '))).toEqual(reason);
		expect(encodeWorkoutFile(ride(percents(), 'two\nlines'))).toEqual(reason);
	});

	it('skips a workout without steps', () => {
		expect(encodeWorkoutFile(ride([]))).toEqual({
			ok: true,
			value: { skip: 'The workout has no steps, so there is nothing to encode.' }
		});
	});

	it('skips pace and heart-rate targets', () => {
		const reason = {
			ok: true,
			value: { skip: 'Pace and heart-rate step targets have no workout-file encoder in v1.' }
		};
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'pace', min: 240, max: 300 }]))).toEqual(
			reason
		);
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'hr', min: 140, max: 160 }]))).toEqual(
			reason
		);
	});

	it('skips steps mixing percent and absolute watts', () => {
		expect(
			encodeWorkoutFile(
				ride([
					{ minutes: 5, kind: 'percent', percent: 80 },
					{ minutes: 5, kind: 'power', watts: 250 }
				])
			)
		).toEqual({
			ok: true,
			value: { skip: 'Steps mixing percent and absolute watts have no workout-file encoder in v1.' }
		});
	});

	it('skips steps the file format cannot represent, naming the step', () => {
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'percent', percent: 0 }]))).toEqual({
			ok: true,
			value: {
				skip: 'Step 1 cannot be written to a .zwo file: its duration or percent is not representable.'
			}
		});
		expect(encodeWorkoutFile(ride([{ minutes: 0, kind: 'percent', percent: 80 }]))).toEqual({
			ok: true,
			value: {
				skip: 'Step 1 cannot be written to a .zwo file: its duration or percent is not representable.'
			}
		});
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'power', watts: -10 }]))).toEqual({
			ok: true,
			value: {
				skip: 'Step 1 cannot be written to an .erg file: its duration or watts is not representable.'
			}
		});
		expect(
			encodeWorkoutFile(ride([{ minutes: Number.NaN, kind: 'power', watts: 200 }]))
		).toEqual({
			ok: true,
			value: {
				skip: 'Step 1 cannot be written to an .erg file: its duration or watts is not representable.'
			}
		});
	});
});
