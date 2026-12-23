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

it('expands a ramp into one-minute steps at each part midpoint', () => {
	const result = swfToWorkout(
		workout([
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 120 },
				intensity: {
					type: 'ramp',
					quantity: 'power',
					start: { percent: 20, of: 'ftp' },
					end: { percent: 100, of: 'ftp' }
				}
			}
		])
	);
	expect(result).toEqual({
		ok: true,
		value: {
			name: 'Distance step',
			sport: 'ride',
			steps: [
				{ minutes: 1, percent: 40 },
				{ minutes: 1, percent: 80 }
			]
		}
	});
});

it('refuses a step without a target instead of guessing one', () => {
	const result = swfToWorkout(
		workout([
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 300 }
			}
		])
	);
	expect(result).toEqual({
		ok: false,
		error: 'This workout has a step without a target, such as free ride.'
	});
});
