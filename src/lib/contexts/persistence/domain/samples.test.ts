// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { splitInlineSamples, splitRecording } from './samples';
import type { RestoreData } from './model';

const samples = [{ at: 1, power: 200 }];

it('splits a recording into its summary row and its samples row', () => {
	expect(splitRecording({ id: 'r', sport: 'ride', samples })).toEqual({
		recording: { id: 'r', sport: 'ride' },
		samples: { id: 'r', samples }
	});
	expect(splitRecording({ id: 'r', sport: 'ride' })).toEqual({
		recording: { id: 'r', sport: 'ride' },
		samples: null
	});
});

it('splits restored rows from before the split and keeps a samples row already in the file', () => {
	const data: RestoreData['data'] = {
		'analysis.recordings': [
			{ id: 'old', sport: 'ride', samples },
			{ id: 'both', sport: 'ride', samples: [{ at: 9 }] },
			{ id: 'new', sport: 'ride' }
		],
		'analysis.samples': [{ id: 'both', samples }]
	};
	expect(splitInlineSamples(data)).toEqual({
		'analysis.recordings': [
			{ id: 'old', sport: 'ride' },
			{ id: 'both', sport: 'ride' },
			{ id: 'new', sport: 'ride' }
		],
		'analysis.samples': [
			{ id: 'both', samples },
			{ id: 'old', samples }
		]
	});
});

it('leaves already split data untouched', () => {
	const data: RestoreData['data'] = { 'analysis.recordings': [{ id: 'new', sport: 'ride' }] };
	expect(splitInlineSamples(data)).toBe(data);
});
