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

it('offers ride, run and swim with their load methods today', () => {
	expect(planSportOptions()).toEqual([
		{ value: 'ride', label: 'Ride', noun: 'rides', method: 'powerTSS' },
		{ value: 'run', label: 'Run', noun: 'runs', method: 'rTSS' },
		{ value: 'swim', label: 'Swim', noun: 'swims', method: 'sTSS' }
	]);
});

it('offers a sport registered later when it scores load, and never one without load', () => {
	const registry = registerSports(extra('row', 'Row', 'hrTSS'), extra('walk', 'Walk', 'none'));
	if (!registry.ok) throw Error(registry.error);
	expect(planSportOptions(registry.value).map((option) => option.value)).toEqual([
		'ride',
		'run',
		'swim',
		'row'
	]);
	expect(planSportOptions(registry.value)[3]).toEqual({
		value: 'row',
		label: 'Row',
		noun: 'rows',
		method: 'hrTSS'
	});
});
