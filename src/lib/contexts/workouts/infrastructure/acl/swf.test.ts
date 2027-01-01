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
		error: 'Distance steps are only available for swimming.'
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

it('reads a rowing workout in minutes and percent of the FTP', () => {
	const row = (quantity: 'power' | 'speed') =>
		swfToWorkout({
			...workout([
				{
					type: 'step',
					volume: { type: 'constant', quantity: 'duration', value: 600 },
					intensity: {
						type: 'constant',
						quantity,
						value: { percent: 80, of: quantity === 'power' ? 'ftp' : 'threshold' }
					}
				} as SwfWorkout['content'][number]
			]),
			sport: 'rowing'
		});
	expect(row('power')).toMatchObject({
		ok: true,
		value: { sport: 'row', steps: [{ minutes: 10, percent: 80 }] }
	});
	expect(row('speed').ok).toBe(false);
});

it('converts swimming distance and attaches the following rest', () => {
	const result = swfToWorkout({
		title: '10 × 100 m',
		sport: 'swimming',
		content: [
			{
				type: 'repeat',
				count: 2,
				content: [
					{
						type: 'step',
						volume: { type: 'constant', quantity: 'distance', value: 100 },
						intensity: {
							type: 'constant',
							quantity: 'speed',
							value: { percent: 90, of: 'threshold' }
						}
					},
					{
						type: 'step',
						effort: 'rest',
						volume: { type: 'constant', quantity: 'duration', value: 20 }
					}
				]
			}
		]
	});
	expect(result).toEqual({
		ok: true,
		value: {
			name: '10 × 100 m',
			sport: 'swim',
			steps: [
				{ metres: 100, percent: 90, restSeconds: 20 },
				{ metres: 100, percent: 90, restSeconds: 20 }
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

it('refuses a swim that starts with a rest', () => {
	const rest = {
		type: 'step',
		effort: 'rest',
		volume: { type: 'constant', quantity: 'duration', value: 20 }
	} as const;
	expect(swfToWorkout({ title: 'Rest', sport: 'swimming', content: [rest] })).toEqual({
		ok: false,
		error: 'Swim rest must follow a distance step and have a duration.'
	});
});
