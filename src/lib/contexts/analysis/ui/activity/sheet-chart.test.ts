// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { CHART_COLORS, drawChart, readRuns, ruler, scale, type ChartColors } from './sheet-chart';
import { sheetSeries } from './sheet-series';
import { recorder, route, timeline } from './sheet-series.fixture';

const pad = { l: 0, r: 0, t: 8, b: 24 };
const labels = (rule: ReturnType<typeof ruler>) => rule.ticks.map(({ label }) => label);

describe('ruler', () => {
	it('rules a route in kilometres, from the first full step to the last', () => {
		const series = sheetSeries(timeline(620), route(620)); // 62 km
		expect(labels(ruler(series, 930, pad))).toEqual(['10', '20', '30', '40', '50', '60 km']);
		expect(labels(ruler(series, 350, pad))).toEqual(['20', '40', '60 km']);
	});

	it('rules an activity without a route by the clock, from zero', () => {
		const series = sheetSeries(timeline(384), null); // 64 minutes
		expect(labels(ruler(series, 930, pad))).toEqual([
			'0:00',
			'10:00',
			'20:00',
			'30:00',
			'40:00',
			'50:00',
			'1:00:00'
		]);
	});

	it('finds the moment under a place and the place of a moment', () => {
		const rule = ruler(sheetSeries(timeline(100), route(100)), 500, pad);
		expect(rule.x(500)).toBeCloseTo(250);
		expect(rule.second(250)).toBeCloseTo(500);
		expect([rule.second(-40), rule.second(9999)]).toEqual([0, 1000]);
	});

	it('labels a short route in fractions', () => {
		const series = sheetSeries(timeline(4), route(4)); // 400 m
		expect(labels(ruler(series, 350, pad))).toEqual(['0.25 km']);
	});
});

describe('scale', () => {
	const series = sheetSeries(timeline(3, { power: [100, 300, null], hr: [150, 150, 150] }), null);

	it('stands power on zero', () => {
		const { y, foot } = scale(series, { channel: 'power', kind: 'zones' }, 124, pad);
		expect(y(0)).toBe(foot);
		expect(y(300)).toBeGreaterThan(pad.t);
	});

	it('gives the lowest value of a raised lane a bar of its own', () => {
		const lane = { channel: 'speed', kind: 'zones' } as const;
		const swum = { ...series, speed: [3, null, 4] };
		const flat = scale(swum, lane, 124, pad);
		const raised = scale(swum, { ...lane, raised: true }, 124, pad);
		expect(flat.y(3)).toBe(flat.foot);
		expect(raised.y(3)).toBeLessThan(raised.foot);
	});

	it('keeps a flat line inside the drawing', () => {
		const { y, foot } = scale(series, { channel: 'hr', kind: 'line' }, 124, pad);
		expect(y(150)).toBeGreaterThan(pad.t);
		expect(y(150)).toBeLessThan(foot);
	});
});

it('reads a dropout as a gap', () => {
	expect(readRuns([null, 1, 2, null, 3])).toEqual([
		[1, 2],
		[4, 4]
	]);
	expect(readRuns([])).toEqual([]);
});

describe('drawChart', () => {
	const colors = Object.fromEntries(
		Object.keys(CHART_COLORS).map((name) => [name, name])
	) as ChartColors;
	const base = { width: 300, height: 124, pad, axis: true, range: null, colors, font: 'x' };

	it('breaks the line where nothing was measured', () => {
		const series = sheetSeries(timeline(5, { hr: [120, 130, null, 140, 150] }), null);
		const { calls, ctx } = recorder();
		drawChart(ctx, { ...base, series, lane: { channel: 'hr', kind: 'line' }, zoneOf: null });
		expect(calls.filter((call) => call.startsWith('moveTo'))).toHaveLength(2);
		expect(calls.filter((call) => call.startsWith('fillText'))).toHaveLength(2);
	});

	it('colours the skyline by zone, dashes its target and veils what is not selected', () => {
		const series = sheetSeries(
			timeline(3, { power: [100, null, 300], target: [90, 90, 290] }),
			null
		);
		const { calls, ctx } = recorder();
		drawChart(ctx, {
			...base,
			axis: false,
			series,
			lane: { channel: 'power', kind: 'zones', target: true },
			range: { from: 10, to: 20 },
			zoneOf: (watts) => (watts > 200 ? 5 : 1)
		});
		expect(calls).toContain('fillStyle=zone1');
		expect(calls).toContain('fillStyle=zone5');
		expect(calls).toContain('setLineDash 5,4');
		expect(calls).toContain('fillStyle=flat');
		expect(calls.some((call) => call.startsWith('fillText'))).toBe(false);
	});

	it('fills the land under the route and uses one colour without thresholds', () => {
		const outside = recorder();
		drawChart(outside.ctx, {
			...base,
			series: sheetSeries(timeline(30), route(30)),
			lane: { channel: 'elevation', kind: 'area' },
			range: { from: 50, to: 100 },
			zoneOf: null
		});
		expect(outside.calls).toContain('globalAlpha=0.28');
		expect(outside.calls).toContain('fillStyle=surface');
		const plain = recorder();
		drawChart(plain.ctx, {
			...base,
			series: sheetSeries(timeline(2, { power: [100, 300] }), null),
			lane: { channel: 'power', kind: 'zones' },
			zoneOf: null
		});
		expect(plain.calls).toContain('fillStyle=power');
	});
});
