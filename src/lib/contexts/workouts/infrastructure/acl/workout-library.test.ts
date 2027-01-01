// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { registerSports } from '$lib/shared-kernel/sports';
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
	['an unsupported sport', { sport: 'curling' }],
	['a blank title', { title: '   ' }],
	['an unknown category', { category: 'gravel' }],
	['a load method that does not match the sport', { loadMethod: 'rTSS' }],
	['a missing duration', { durationMin: 0 }]
])('rejects the whole index for %s', (_, change) => {
	expect(decodeIndex([{ ...row, ...change }]).ok).toBe(false);
});

it('keeps a valid authored planning slot and rejects a malformed one', () => {
	expect(decodeIndex([{ ...row, planningMinutes: 60 }])).toMatchObject({
		ok: true,
		value: [{ planningMinutes: 60, durationMin: 45 }]
	});
	expect(decodeIndex([{ ...row, planningMinutes: 0 }]).ok).toBe(false);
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

it('accepts a sport registered later with its own load method, and only that method', () => {
	const registry = registerSports({
		id: 'paddle',
		label: 'Paddle',
		indoorControl: [],
		outdoorSensors: ['hr'],
		metrics: ['load'],
		load: 'hrTSS',
		autoPauseSpeed: 0.5,
		unit: 'pace'
	});
	if (!registry.ok) throw Error(registry.error);
	const paddling = { ...row, id: 'library:paddle-30', sport: 'paddle', loadMethod: 'hrTSS' };
	expect(decodeIndex([row, paddling], registry.value)).toMatchObject({
		ok: true,
		value: [{ sport: 'ride' }, { sport: 'paddle', loadMethod: 'hrTSS' }]
	});
	expect(decodeIndex([{ ...paddling, loadMethod: 'powerTSS' }], registry.value).ok).toBe(false);
	// Without the registration the row is not read under another sport's rules.
	expect(decodeIndex([paddling]).ok).toBe(false);
});

it('refuses a chunk document in a sport the library format does not map', () => {
	const [entry] = (decodeIndex([row]) as { ok: true; value: never[] }).value;
	expect(
		decodeLibraryWorkout(entry, {
			version: '0.4.0',
			sport: 'skating' as 'swimming',
			title: 'Skate',
			content: []
		}).ok
	).toBe(false);
});
