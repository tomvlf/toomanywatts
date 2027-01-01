// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityDetailDto } from '../../application/queries/activity-detail';
import type { MeasuredSummary } from '../../application/queries/activity-streams';
import { SEVEN_ZONES } from '../../domain/activity-streams/measured';
import { powerZones } from '../../domain/zones';
import {
	effortRows,
	headline,
	heartZoneBars,
	numberGroups,
	powerZoneBars,
	sheetTotals
} from './sheet-numbers';

type Recorded = Partial<ActivityDetailDto['recording']>;
const detail = (recording: Recorded, more: Partial<ActivityDetailDto> = {}) =>
	({
		recording: { id: 'a', ...recording },
		sport: { unit: 'power' },
		activeSeconds: null,
		notes: null,
		...more
	}) as ActivityDetailDto;
const summary = {
	distanceM: 61997,
	movingSeconds: 7686,
	elevationGainM: 725.1,
	avgSpeedKmh: 29.04,
	avgHr: 145,
	avgPower: 181,
	workKj: 1391,
	source: 'track'
} as const;
const measured: MeasuredSummary = {
	avgPower: 181,
	maxPower: 371,
	normalizedPower: 213,
	intensity: 0.8,
	variability: 1.17,
	workKj: 1391,
	avgHr: 145,
	maxHr: 189,
	avgCadence: 85,
	maxSpeed: 53.9,
	zones: null
};
const values = (groups: ReturnType<typeof numberGroups>) =>
	Object.fromEntries(groups.flatMap(({ rows }) => rows));

describe('sheetTotals', () => {
	it('agrees with the stored summary before the track', () => {
		expect(sheetTotals(detail({ summary }), { metres: 1, climbedM: 1 })).toEqual({
			seconds: 7686,
			distanceKm: 61.997,
			climbedM: 725.1,
			speed: 29.04
		});
	});

	it('adds up the track when nothing was stored', () => {
		const totals = sheetTotals(detail({}, { activeSeconds: 1000 }), {
			metres: 5000,
			climbedM: null
		});
		expect(totals).toEqual({ seconds: 1000, distanceKm: 5, climbedM: null, speed: 18 });
	});

	it('invents nothing', () => {
		expect(sheetTotals(detail({}), null)).toEqual({
			seconds: null,
			distanceKm: null,
			climbedM: null,
			speed: null
		});
	});
});

describe('headline', () => {
	const totals = sheetTotals(detail({ summary }), null);

	it('leads a route with distance, time, speed, climbing and power', () => {
		expect(headline(detail({ summary, trackId: 't' }), totals, measured)).toEqual([
			['Distance', '62.0 km'],
			['Time', '2:08:06'],
			['Speed', '29.0 km/h'],
			['Climbing', '725 m'],
			['Power', '181 W']
		]);
	});

	it('leads a route without power with heart rate instead', () => {
		const noPower = { ...summary, avgPower: null };
		const heart = { ...measured, avgPower: null };
		expect(headline(detail({ summary: noPower, trackId: 't' }), totals, heart)).toEqual([
			['Distance', '62.0 km'],
			['Time', '2:08:06'],
			['Speed', '29.0 km/h'],
			['Climbing', '725 m'],
			['Heart rate', '145 bpm']
		]);
	});

	it('reads pace in a pace sport on a route', () => {
		const run = detail(
			{ summary: { ...summary, avgPower: null, avgSpeedKmh: 11.68 }, trackId: 't' },
			{ sport: { unit: 'pace' } as never }
		);
		expect(headline(run, sheetTotals(run, null), null)).toEqual([
			['Distance', '62.0 km'],
			['Time', '2:08:06'],
			['Pace', '5:08 /km'],
			['Climbing', '725 m'],
			['Heart rate', '145 bpm']
		]);
	});

	it('leads an indoor ride with time, power, normalized and load', () => {
		expect(headline(detail({ tss: 75.5 }), totals, measured)).toEqual([
			['Time', '2:08:06'],
			['Power', '181 W'],
			['Normalized', '213 W'],
			['Load', '76']
		]);
	});

	it('leads anything else with time, heart rate and load when there is no power', () => {
		const heart = { ...measured, avgPower: null, normalizedPower: null };
		expect(headline(detail({}), totals, heart)).toEqual([
			['Time', '2:08:06'],
			['Heart rate', '145 bpm'],
			['Load', '--']
		]);
	});
});

describe('numberGroups', () => {
	it('lists every number with the thresholds that were used', () => {
		const used = (value: number | null) => ({ value }) as never;
		const activity = detail(
			{ summary, tss: 137, performance: { decoupling: -0.7, eddington: 41 } as never },
			{ notes: { ftp: used(265), paceSeconds: used(null), hr: used(170) } as never }
		);
		const shown = values(numberGroups(activity, sheetTotals(activity, null), measured));
		expect(shown).toMatchObject({
			'Average speed': '29.0 km/h',
			'Top speed': '53.9 km/h',
			'Normalized power': '213 W',
			Variability: '1.17',
			Work: '1,391 kJ',
			'Heart rate drift': '−0.7%',
			Load: '137',
			Intensity: '0.80',
			'FTP used': '265 W',
			'Threshold heart rate used': '170 bpm',
			Eddington: '41'
		});
		expect(shown).not.toHaveProperty('Threshold pace used');
	});

	it('reads pace in a pace sport and leaves the power group out without power', () => {
		const run = detail(
			{ summary: { ...summary, avgPower: null, avgSpeedKmh: 11.68 } },
			{ sport: { unit: 'pace' } as never }
		);
		const groups = numberGroups(run, sheetTotals(run, null), null);
		expect(groups.map(({ name }) => name)).toEqual([
			'Time and distance',
			'Heart and cadence',
			'Training load'
		]);
		expect(values(groups)).toMatchObject({
			'Average pace': '5:08 /km',
			'Fastest pace': '--',
			'Heart rate drift': '--',
			'Threshold used': '--'
		});
	});

	it('says why there is no load, only when there is none', () => {
		const why = { performance: { loadReason: 'No threshold.' } as never };
		const note = (activity: ActivityDetailDto) =>
			numberGroups(activity, sheetTotals(activity, null), null).at(-1)?.note;
		expect(note(detail(why))).toBe('No threshold.');
		expect(note(detail({ ...why, tss: 40 }))).toBeUndefined();
	});
});

describe('zone bars', () => {
	const bands = {
		totalMinutes: 10,
		bands: SEVEN_ZONES.map((zone, i) => ({ ...zone, minutes: i === 1 ? 8 : i === 0 ? 2 : 0 }))
	};

	it('reads power zones in the watts of the FTP that was used', () => {
		const bars = powerZoneBars(bands, 265);
		expect(bars.map(({ range }) => range).slice(0, 3)).toEqual([
			'0 to 145',
			'146 to 198',
			'199 to 238'
		]);
		expect(bars[6]).toMatchObject({ name: 'Sprint', range: '398 and up', seconds: 0, hue: 7 });
		expect(bars.slice(0, 2).map(({ share }) => share)).toEqual([0.25, 1]);
	});

	it('shows the watts of the athlete’s own zones, also where 55% is a whole watt', () => {
		for (const ftp of [200, 250, 255])
			expect(powerZoneBars(bands, ftp).map(({ range }) => range)).toEqual(
				powerZones('ride', ftp)!.map(({ low, high }) =>
					high === null ? `${low} and up` : `${low ?? 0} to ${high}`
				)
			);
	});

	it('falls back to percent without an FTP', () => {
		expect(powerZoneBars(bands, null)[1].range).toBe('56 to 75%');
	});

	it('names heart rate zones and gives an empty session no bars', () => {
		const zones = [
			{ id: 'h1', name: 'Zone 1', low: null, high: 138 },
			{ id: 'h2', name: 'Zone 2', low: 139, high: null }
		] as never;
		expect(heartZoneBars(zones, [0, 0])).toMatchObject([
			{ name: 'Recovery', range: '0 to 138', share: 0, hue: 1 },
			{ name: 'Aerobic', range: '139 and up', share: 0, hue: 2 }
		]);
	});
});

it('sets best efforts beside the weeks before, without inventing a comparison', () => {
	const row = (seconds: number, value: number, best: number | null) => ({
		seconds,
		value,
		best,
		bestId: null,
		bestAt: null
	});
	const rows = effortRows(
		[row(5, 360, 391), row(15, 350, null), row(300, 310, 305), row(3600, 203, null)],
		[{ seconds: 300, value: 310, from: 100, to: 400 }]
	);
	expect(rows.map(({ label, watts, note, best }) => [label, watts, note, best])).toEqual([
		['5 s', '360 W', '92%', false],
		['5 min', '310 W', '+5 W, best', true],
		['1 h', '203 W', '--', false]
	]);
	expect(rows.map(({ span, share }) => [span, share === 1])).toEqual([
		[null, false],
		[{ from: 100, to: 400 }, true],
		[null, false]
	]);
});

it('reads a row in metres and per 500 m with its watts and strokes, without climbing', () => {
	const row = detail(
		{
			summary: {
				...summary,
				distanceM: 2000,
				movingSeconds: 500,
				elevationGainM: null,
				avgSpeedKmh: 14.4,
				avgPower: 180
			}
		},
		{ sport: { id: 'row', unit: 'watts', paceMetres: 500, level: true } as never }
	);
	const totals = sheetTotals(row, null);
	expect(headline(row, totals, null)).toEqual([
		['Distance', '2,000 m'],
		['Time', '8:20'],
		['Pace', '2:05 /500\u00a0m'],
		['Power', '180 W']
	]);
	const groups = numberGroups(row, totals, { ...measured, avgCadence: 24 });
	const all = values(groups);
	expect(groups.map(({ name }) => name)).toContain('Heart and strokes');
	expect(all['Average stroke rate']).toBe('24 spm');
	expect(Object.keys(all)).not.toContain('Climbing');
	expect(Object.keys(all)).not.toContain('Average cadence');
});

it('reads a swim in metres and per 100 m, without climbing or cadence', () => {
	const swim = detail(
		{
			summary: {
				...summary,
				distanceM: 1500,
				movingSeconds: 1800,
				elevationGainM: null,
				avgSpeedKmh: 3,
				avgPower: null,
				avgHr: null
			},
			tss: 41.6
		},
		{
			sport: { id: 'swim', unit: 'pace', paceMetres: 100, level: true } as never,
			notes: { ftp: { value: null }, paceSeconds: { value: 1050 }, hr: { value: null } } as never
		}
	);
	const totals = sheetTotals(swim, null);
	expect(headline(swim, totals, null)).toEqual([
		['Distance', '1,500 m'],
		['Time', '30:00'],
		['Pace', '2:00 /100\u00a0m'],
		['Load', '42']
	]);
	expect(headline(swim, totals, { ...measured, avgPower: null }).at(-1)).toEqual([
		'Heart rate',
		'145 bpm'
	]);
	const all = values(numberGroups(swim, totals, null));
	expect(all['Threshold pace used']).toBe('1:45 /100\u00a0m');
	expect(Object.keys(all)).not.toContain('Climbing');
	expect(Object.keys(all)).not.toContain('Average cadence');
});
