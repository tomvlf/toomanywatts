// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { zwoToSwf } from '$lib/formats/zwo-swf';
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

/** Reads back the rows of a `[COURSE DATA]` section: minutes from the start, and watts. */
function parseErg(contents: string): { minutes: number; watts: number }[] {
	const lines = contents.split('\n');
	return lines
		.slice(lines.indexOf('[COURSE DATA]') + 1, lines.indexOf('[END COURSE DATA]'))
		.map((line) => {
			const [minutes, watts] = line.trim().split(/\s+/);
			return { minutes: Number(minutes), watts: Number(watts) };
		});
}

/** Returns the encoded file, or fails the test when the outcome is a skip. */
function fileOf(outcome: ReturnType<typeof encodeWorkoutFile>): {
	filename: string;
	contents: string;
} {
	if (!('filename' in outcome)) throw Error('expected an encoded file');
	return outcome;
}

describe('encodeWorkoutFile .zwo', () => {
	it('reads back as the same seconds and percentages', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(percents())));
		expect(filename).toBe('Test workout.zwo');
		const read = zwoToSwf(contents);
		if (!read.ok) throw new Error(read.error);
		const [section] = read.value.workout.content;
		expect(section).toMatchObject({
			content: [
				[600, 50],
				[180, 88],
				[600, 75]
			].map(([value, percent]) => ({
				type: 'step',
				volume: { value },
				intensity: { value: { percent, of: 'ftp' } }
			}))
		});
	});

	it('escapes &, < and > in the name and still reads back', () => {
		const name = 'A & B <C> "D"';
		const { contents } = fileOf(encodeWorkoutFile(ride(percents(), name)));
		expect(contents).toContain('<name>A &amp; B &lt;C&gt; "D"</name>');
		expect(zwoToSwf(contents)).toMatchObject({
			ok: true,
			value: { workout: { title: name } }
		});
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

	it('sanitizes the file name but keeps the full name inside the file', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(percents(), 'Sweet/Spot: 4x8?')));
		expect(filename).toBe('Sweet_Spot_ 4x8_.zwo');
		expect(contents).toContain('<name>Sweet/Spot: 4x8?</name>');
	});
});

describe('encodeWorkoutFile .erg', () => {
	it('writes both sections, closed, with a start and an end row per step', () => {
		const { filename, contents } = fileOf(encodeWorkoutFile(ride(watts(), 'Watts: session')));
		expect(filename).toBe('Watts_ session.erg');
		expect(contents).toBe(
			[
				'[COURSE HEADER]',
				'VERSION = 2',
				'UNITS = ENGLISH',
				'DESCRIPTION = Watts: session',
				'FILE NAME = Watts_ session',
				'MINUTES WATTS',
				'[END COURSE HEADER]',
				'[COURSE DATA]',
				'0.00\t150',
				'10.00\t150',
				'10.00\t300',
				'13.00\t300',
				'13.00\t200',
				'23.00\t200',
				'[END COURSE DATA]',
				''
			].join('\n')
		);
	});

	it('keeps the length of the last step', () => {
		const { contents } = fileOf(encodeWorkoutFile(ride(watts())));
		expect(parseErg(contents).at(-1)).toEqual({ minutes: 23, watts: 200 });
	});
});

describe('encodeWorkoutFile skips', () => {
	it('skips a run, and any other non-ride sport', () => {
		expect(encodeWorkoutFile({ ...ride(percents()), sport: 'run' })).toEqual({
			skip: 'Sport "run" has no workout-file encoder in v1.'
		});
		expect(encodeWorkoutFile({ ...ride(percents()), sport: 'swim' })).toEqual({
			skip: 'Sport "swim" has no workout-file encoder in v1.'
		});
	});

	it('skips a workout without a usable single-line name', () => {
		const reason = {
			skip: 'The workout has no usable single-line name, and a name is never fabricated.'
		};
		expect(encodeWorkoutFile(ride(percents(), '  '))).toEqual(reason);
		expect(encodeWorkoutFile(ride(percents(), 'two\nlines'))).toEqual(reason);
	});

	it('skips a workout without steps', () => {
		expect(encodeWorkoutFile(ride([]))).toEqual({
			skip: 'The workout has no steps, so there is nothing to encode.'
		});
	});

	it('skips pace and heart-rate targets', () => {
		const reason = {
			skip: 'Pace and heart-rate step targets have no workout-file encoder in v1.'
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
			skip: 'Steps mixing percent and absolute watts have no workout-file encoder in v1.'
		});
	});

	it('skips steps the file format cannot represent, naming the step', () => {
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'percent', percent: 0 }]))).toEqual({
			skip: 'Step 1 cannot be written to a .zwo file: its duration or percent is not representable.'
		});
		expect(encodeWorkoutFile(ride([{ minutes: 0, kind: 'percent', percent: 80 }]))).toEqual({
			skip: 'Step 1 cannot be written to a .zwo file: its duration or percent is not representable.'
		});
		expect(encodeWorkoutFile(ride([{ minutes: 5, kind: 'power', watts: -10 }]))).toEqual({
			skip: 'Step 1 cannot be written to an .erg file: its duration or watts is not representable.'
		});
		expect(encodeWorkoutFile(ride([{ minutes: Number.NaN, kind: 'power', watts: 200 }]))).toEqual({
			skip: 'Step 1 cannot be written to an .erg file: its duration or watts is not representable.'
		});
	});
});
