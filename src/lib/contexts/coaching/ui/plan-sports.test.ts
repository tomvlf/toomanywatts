// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { registerSports, type SportDescriptor } from '$lib/shared-kernel/sports';
import { planSportOptions } from './plan-sports';

const extra = (id: string, label: string, load: SportDescriptor['load']): SportDescriptor => ({
	id,
	label,
	indoorControl: [],
	outdoorSensors: ['hr'],
	metrics: load === 'none' ? [] : ['load'],
	load,
	autoPauseSpeed: 0.5,
	unit: 'pace'
});

it('offers every sport of the app with their load methods today', () => {
	expect(planSportOptions()).toEqual([
		{ value: 'ride', label: 'Ride', noun: 'rides', method: 'powerTSS' },
		{ value: 'run', label: 'Run', noun: 'runs', method: 'rTSS' },
		{ value: 'swim', label: 'Swim', noun: 'swims', method: 'sTSS' },
		{ value: 'row', label: 'Row', noun: 'rows', method: 'powerTSS' }
	]);
});

it('offers a sport registered later when it scores load, and never one without load', () => {
	const registry = registerSports(
		extra('paddle', 'Paddle', 'hrTSS'),
		extra('walk', 'Walk', 'none')
	);
	if (!registry.ok) throw Error(registry.error);
	expect(planSportOptions(registry.value).map((option) => option.value)).toEqual([
		'ride',
		'run',
		'swim',
		'row',
		'paddle'
	]);
	expect(planSportOptions(registry.value)[4]).toEqual({
		value: 'paddle',
		label: 'Paddle',
		noun: 'paddles',
		method: 'hrTSS'
	});
});
