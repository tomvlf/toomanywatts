// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { timeline } from '../../domain/activity-streams/timeline';
import { extent, panels, readout, withoutChannels, withChannel } from './timeline-chart';

const sample = (second: number, power: number | null, hr: number | null = null) => ({
	at: second * 1000,
	power,
	hr,
	cadence: null,
	speedMps: null,
	grade: null
});

describe('timeline chart', () => {
	it('stacks one panel per measured channel with the target over power', () => {
		const line = timeline([sample(0, 100, 120), sample(1, 200, null)], [100, 200]);
		expect(panels(line)).toEqual([
			{ channel: 'power', overlay: 'target' },
			{ channel: 'hr', overlay: null }
		]);
		expect(panels(timeline([sample(0, null, 130)]))).toEqual([{ channel: 'hr', overlay: null }]);
	});

	it('spans from zero for power, pads flat lines and ignores gaps', () => {
		expect(extent([150, null, 250], true)).toEqual({ min: 0, max: 250 });
		expect(extent([150, null, 250], false)).toEqual({ min: 150, max: 250 });
		expect(extent([140, 140], false)).toEqual({ min: 139, max: 141 });
		expect(extent([null], true)).toEqual({ min: 0, max: 1 });
	});

	it('reads every drawn channel at the crosshair, missing ones as --', () => {
		const line = timeline([sample(0, 100, 120), sample(61, null, 130)], undefined, [0, 1]);
		expect(readout(line, 0)).toBe('0:00 · Lap 1 · Power 100 W · Heart rate 120 bpm');
		expect(readout(line, 61)).toBe('1:01 · Lap 2 · Power -- · Heart rate 130 bpm');
		expect(readout(line, 999)).toBe('');
		const coarse = timeline([sample(0, 100), sample(9, 300)], undefined, undefined, 5);
		expect(readout(coarse, 0)).toBe('0:00–0:02 · Power 100 W');
	});

	it('leaves out the channels hidden in the drawer, from panels and readout', () => {
		const line = timeline([sample(0, 100, 120)]);
		const shown = withoutChannels(line, new Set(['hr' as const]));
		expect(panels(shown)).toEqual([{ channel: 'power', overlay: null }]);
		expect(readout(shown, 0)).toBe('0:00 · Power 100 W');
		expect(withoutChannels(line, new Set())).toBe(line);
	});

	it('joins a channel from elsewhere, and ignores one with nothing measured', () => {
		const line = timeline([sample(0, 100)]);
		// No measured value at all: the timeline is unchanged.
		expect(withChannel(line, 'grade', [null, null])).toBe(line);
		// A measured channel is appended and reads at the crosshair.
		const withGrade = withChannel(line, 'grade', [5, null]);
		expect(panels(withGrade)).toEqual([
			{ channel: 'power', overlay: null },
			{ channel: 'grade', overlay: null }
		]);
		expect(readout(withGrade, 0)).toBe('0:00 · Power 100 W · Grade 5.0 %');
	});
});
