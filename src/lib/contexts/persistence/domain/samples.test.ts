// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { splitRecording } from './samples';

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
