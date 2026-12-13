// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { decodeIndex, decodeLibraryWorkout } from './workout-library';

const row = {
	id: 'library:z2-45',
	sport: 'ride',
	title: 'Z2 45',
	category: 'endurance',
	durationMin: 45,
	tssAtFtp: 31.7,
	if: 0.65,
	difficulty: 'easy',
	emphasis: 'endurance',
	loadMethod: 'powerTSS',
	zones: [0, 2700, 0, 0, 0, 0, 0],
	tags: ['z2', 3]
};

it('keeps unknown calibration as null rather than zero', () => {
	const result = decodeIndex([
		{ ...row, tssAtFtp: null, if: 'n/a', difficulty: 'brutal', zones: [1] }
	]);
	expect(result).toMatchObject({
		ok: true,
		value: [{ tssAtFtp: null, if: null, difficulty: null, zones: [], tags: ['z2'] }]
	});
});

it.each([
	['a non-library ID', { id: 'z2-45' }],
	['an unsupported sport', { sport: 'swim' }],
	['a blank title', { title: '   ' }],
	['an unknown category', { category: 'gravel' }],
	['a load method that does not match the sport', { loadMethod: 'rTSS' }],
	['a missing duration', { durationMin: 0 }]
])('rejects the whole index for %s', (_, change) => {
	expect(decodeIndex([{ ...row, ...change }]).ok).toBe(false);
});

it('refuses a chunk document whose sport disagrees with the index', () => {
	const [entry] = (decodeIndex([row]) as { ok: true; value: never[] }).value;
	const result = decodeLibraryWorkout(entry, {
		version: '0.4.0',
		sport: 'running',
		title: 'Run',
		content: [
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 600 },
				intensity: { type: 'constant', quantity: 'power', value: { percent: 60, of: 'ftp' } }
			}
		]
	});
	expect(result.ok).toBe(false);
});
