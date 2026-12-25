// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisActivityReader } from './analysis-activity-reader';

const item = (id: string, recordedAt: number | null, name: string | null = null) => ({
	id,
	sport: 'ride',
	sportLabel: 'Ride',
	kind: null,
	kindLabel: 'Ride',
	recordedAt,
	durationMinutes: 30,
	tss: null,
	loadMethod: null,
	loadGap: null,
	simulated: false,
	name,
	distanceM: null,
	movingSeconds: null,
	elevationGainM: null,
	avgSpeedKmh: null,
	avgHr: null,
	avgPower: null,
	workKj: null,
	best5sWatts: null,
	best5sWattsPerKg: null
});

it('maps dated activities to calendar days and leaves undated ones out', async () => {
	const reader = analysisActivityReader(
		async () =>
			ok([item('a', Date.parse('2026-12-16T10:00:00Z'), 'Morning ride'), item('b', null)]),
		(time) => new Date(time).toISOString().slice(0, 10)
	);
	expect(await reader.list()).toEqual({
		ok: true,
		value: [
			{
				id: 'a',
				sport: 'ride',
				day: '2026-12-16',
				durationMinutes: 30,
				tss: null,
				simulated: false,
				name: 'Morning ride'
			}
		]
	});
});

it('keeps an Analysis failure an error', async () => {
	const reader = analysisActivityReader(async () => err('locked'), String);
	expect(await reader.list()).toEqual({
		ok: false,
		error: 'Analysis could not list activities: locked'
	});
});
