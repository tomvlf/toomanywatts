// SPDX-License-Identifier: Apache-2.0
// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { importZwo } from './zwo';

const cycling = `<workout_file><name>Hills &amp; flats</name><sportType>bike</sportType>
	<workout><SteadyState Duration="300" Power="0.55"/>
	<IntervalsT Repeat="2" OnDuration="60" OnPower="1.1" OffDuration="30" OffPower="0.6"/></workout>
</workout_file>`;

it('preserves ZWO FTP fractions as cycling percentages, not watts or pace', () => {
	const on = { minutes: 1, percent: 110 };
	const off = { minutes: 0.5, percent: 60 };
	expect(importZwo(cycling, 'Ride')).toEqual({
		ok: true,
		value: {
			name: 'Hills & flats',
			sport: 'ride',
			steps: [{ minutes: 5, percent: 55 }, on, off, on, off]
		}
	});
});

it('refuses non-cycling sources and destinations and malformed or unsupported steps', () => {
	expect(importZwo(cycling, 'Run')).toMatchObject({
		ok: false,
		error: expect.stringContaining('cycling')
	});
	for (const xml of [
		cycling.replace('bike', 'run'),
		cycling.replace('bike', ''),
		cycling.replace('0.55', 'NaN'),
		cycling.replace('SteadyState', 'Ramp'),
		cycling.replace('Repeat="2"', 'Repeat="10000000"'),
		'<workout_file>'
	])
		expect(importZwo(xml).ok).toBe(false);
});

it('imports warmup and cooldown ramps as one-minute steps at each part midpoint', () => {
	const xml = cycling.replace(
		'<SteadyState Duration="300" Power="0.55"/>',
		'<Warmup Duration="120" PowerLow="0.5" PowerHigh="0.7" pace="0"/>'
	);
	const imported = importZwo(xml);
	expect(imported.ok && imported.value.steps.slice(0, 2)).toEqual([
		{ minutes: 1, percent: 55 },
		{ minutes: 1, percent: 65 }
	]);
});

it('rejects free ride blocks instead of inventing a target', () => {
	const xml = cycling.replace(
		'<SteadyState Duration="300" Power="0.55"/>',
		'<FreeRide Duration="300"/>'
	);
	expect(importZwo(xml)).toMatchObject({ ok: false, error: expect.stringContaining('free ride') });
});
