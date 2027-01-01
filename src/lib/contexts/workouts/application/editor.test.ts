// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { draftDrawing, draftStep, type DraftStep } from './editor';

const power = (minutes: number | undefined, from: string): DraftStep => ({
	minutes,
	kind: 'power',
	from,
	to: ''
});

describe('draftDrawing', () => {
	it('draws the complete steps and leaves out the ones still being typed', () => {
		const drafts = [power(10, '100'), power(5, ''), power(undefined, '200'), power(5, '200')];
		expect(draftDrawing('ride', drafts, 200)).toEqual({
			blocks: [
				{ seconds: 600, from: 50, to: 50, zone: 1 },
				{ seconds: 300, from: 100, to: 100, zone: 4 }
			],
			ofThreshold: true
		});
	});

	it('draws watts against the hardest step without an FTP, with no zone', () => {
		expect(draftDrawing('ride', [power(10, '100'), power(5, '200')], null)).toEqual({
			blocks: [
				{ seconds: 600, from: 50, to: 50, zone: null },
				{ seconds: 300, from: 100, to: 100, zone: null }
			],
			ofThreshold: false
		});
	});

	it('draws nothing for an empty draft', () => {
		expect(draftDrawing('run', [{ kind: 'pace', from: '4:', to: '' }], null).blocks).toEqual([]);
	});
});

it('converts a swim pace from seconds per 100 m to the stored seconds per km', () => {
	expect(draftStep({ minutes: 10, kind: 'pace', from: '1:30', to: '2:00' }, 100)).toEqual({
		minutes: 10,
		target: { kind: 'pace', min: 900, max: 1200 }
	});
});

it('builds and draws a distance step with rest only when CSS is known', () => {
	const draft: DraftStep = {
		distance: true,
		metres: 100,
		percent: 100,
		restSeconds: 20,
		kind: 'pace',
		from: '',
		to: ''
	};
	expect(draftStep(draft)).toEqual({ metres: 100, percent: 100, restSeconds: 20 });
	expect(draftDrawing('swim', [draft], null).blocks).toEqual([]);
	expect(draftDrawing('swim', [draft], null, 600)).toEqual({
		blocks: [
			{ seconds: 60, from: 100, to: 100, zone: null, metres: 100 },
			{ seconds: 20, from: 0, to: 0, zone: null, rest: true }
		],
		ofThreshold: true
	});
});

it('leaves out a step longer than a day, which is a typing mistake', () => {
	expect(draftDrawing('ride', [power(100_000, '100')], 200).blocks).toEqual([]);
	expect(draftDrawing('ride', [power(24 * 60, '100')], 200).blocks).toHaveLength(1);
});
