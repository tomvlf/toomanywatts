// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { SwfWorkout } from '$lib/formats/swf';
import { swfToWorkout } from './swf';

const workout = (content: SwfWorkout['content']): SwfWorkout => ({
	title: 'Distance step',
	sport: 'cycling',
	content
});

it('rejects distance steps instead of inventing a duration', () => {
	const result = swfToWorkout(
		workout([
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'distance', value: 1000 },
				intensity: {
					type: 'constant',
					quantity: 'power',
					value: { percent: 65, of: 'ftp' }
				}
			}
		])
	);
	expect(result).toEqual({
		ok: false,
		error: 'Library steps need a duration; distance steps are not supported yet.'
	});
});
