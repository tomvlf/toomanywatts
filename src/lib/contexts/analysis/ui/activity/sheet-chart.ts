// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws one measurement along the activity.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { extent } from '$lib/shared-kernel/arrays';
import { formatClock } from '$lib/shared-kernel/units';
import type { TimeSpan } from '../../application/queries/activity-streams';
import type { SheetChannel } from './sheet-format';
import { kmAt, secondAt, type SheetSeries } from './sheet-series';

/** Space around the drawing, in CSS pixels. */
export type Pad = Readonly<{ l: number; r: number; t: number; b: number }>;

/** The one line of the chart: an area, a line, or a skyline in zone colours with its target. */
export type Lane = Readonly<{
	/** Which measurement. */
	channel: SheetChannel;
	/** Drawn as an area, as a line, or as bars in the colors of the zones. */
	kind: 'area' | 'line' | 'zones';
	/** Whether to draw what the workout asked for too. */
	target?: boolean;
	/** Leaves room under the lowest value, so the slowest stretch of a swim still has a bar. */
	raised?: boolean;
}>;

/** Positions along the chart: kilometres on a route, seconds without one. */
export type Ruler = Readonly<{
	/** Turns a moment into a place, in pixels. */
	x: (second: number) => number;
	/** Turns a place back into a moment, in seconds. */
	second: (x: number) => number;
	/** The marks under the chart with their words. */
	ticks: readonly Readonly<{ x: number; label: string }>[];
}>;

/** The distances between two marks to choose from, in kilometres. */
const KM_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100];
/** The times between two marks to choose from, in seconds. */
const SECOND_STEPS = [30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200];
/** Pixels one label needs. */
const LABEL_WIDTH = 90;

/** Rule the chart over `width` pixels; labels take the smallest step that leaves them room. */
export function ruler(series: SheetSeries, width: number, pad: Pad): Ruler {
	const inner = Math.max(1, width - pad.l - pad.r);
	const byRoute = series.route !== null;
	const total = Math.max(1e-6, byRoute ? series.totalKm : series.duration);
	/** The place from left to right for a time or distance. */
	const at = (position: number) => pad.l + (position / total) * inner;
	const steps = byRoute ? KM_STEPS : SECOND_STEPS;
	const room = Math.max(2, Math.floor(width / LABEL_WIDTH));
	const step =
		steps.find((candidate) => Math.floor(total / candidate) <= room) ?? steps[steps.length - 1];
	const count = Math.floor(total / step + 1e-6);
	// A route starts at its start dot; only a clock says zero.
	const first = byRoute ? 1 : 0;
	const ticks = Array.from({ length: count + 1 - first }, (_, nth) => {
		const i = nth + first;
		const position = i * step;
		const digits = step >= 1 ? 0 : step < 0.5 ? 2 : 1;
		const label = byRoute
			? `${formatNumber(position, digits, true)}${i === count ? ' km' : ''}`
			: formatClock(position);
		return { x: at(position), label };
	});
	return {
		x: (second) => at(byRoute ? kmAt(series, second) : second),
		second: (x) => {
			const position = (Math.min(1, Math.max(0, (x - pad.l) / inner)) || 0) * total;
			return byRoute ? secondAt(series, position) : position;
		},
		ticks
	};
}

/** Heights on the chart; `y` keeps a value inside the drawing. */
export type Scale = Readonly<{ y: (value: number) => number; foot: number }>;

/** Power stands on zero; the others fill the height, with elevation and a raised lane lifted off the ground. */
export function scale(series: SheetSeries, lane: Lane, height: number, pad: Pad): Scale {
	const values = series[lane.channel].filter((value) => value !== null);
	const found = extent(values);
	let [low, high] = found ?? [0, 1];
	if (lane.kind !== 'line' && lane.channel === 'power') low = Math.min(0, low);
	if (high - low < 1e-6) [low, high] = [low - 1, high + 1];
	if (lane.channel === 'elevation' || lane.raised) low -= (high - low) * 0.25;
	high += (high - low) * 0.06;
	const foot = height - pad.b;
	const inner = Math.max(1, foot - pad.t);
	return {
		foot,
		y: (value) => foot - ((Math.min(high, Math.max(low, value)) - low) / (high - low)) * inner
	};
}

/** Token names the chart reads through cssColors. */
export const CHART_COLORS = {
	ink: '--color-text',
	muted: '--color-muted',
	surface: '--color-surface',
	flat: '--color-surface-sunken',
	power: '--color-sheet-power',
	hr: '--color-sheet-hr',
	speed: '--color-sheet-speed',
	cadence: '--color-sheet-cadence',
	elevation: '--color-sheet-elevation',
	zone1: '--color-zone-1',
	zone2: '--color-zone-2',
	zone3: '--color-zone-3',
	zone4: '--color-zone-4',
	zone5: '--color-zone-5',
	zone6: '--color-zone-6',
	zone7: '--color-zone-7'
} as const;
/** The colors of the chart, ready to use. */
export type ChartColors = Readonly<Record<keyof typeof CHART_COLORS, string>>;

/** Runs of buckets with a reading: a dropout is a gap in the drawing, never a line across it. */
export function readRuns(values: readonly (number | null)[]): [from: number, to: number][] {
	const runs: [number, number][] = [];
	let from = -1;
	for (let i = 0; i <= values.length; i++) {
		const read = i < values.length && values[i] !== null;
		if (read && from < 0) from = i;
		else if (!read && from >= 0) {
			runs.push([from, i - 1]);
			from = -1;
		}
	}
	return runs;
}

/** Everything one drawing of the chart needs. */
export type ChartDrawing = Readonly<{
	/** The measurements. */
	series: SheetSeries;
	/** Which measurement, and how to draw it. */
	lane: Lane;
	/** The width, in pixels. */
	width: number;
	/** The height, in pixels. */
	height: number;
	/** The room around the drawing. */
	pad: Pad;
	/** Whether to show marks under it. */
	axis: boolean;
	/** The chosen part; null when none is. */
	range: TimeSpan | null;
	/** The colors. */
	colors: ChartColors;
	/** The typeface. */
	font: string;
	/** Zone of a reading, 1 to 7; null draws the skyline in the channel's own colour. */
	zoneOf: ((value: number) => number) | null;
}>;

/** Draw the chart once. The moving cursor is not part of it, so sliding costs no redraw. */
export function drawChart(ctx: CanvasRenderingContext2D, d: ChartDrawing) {
	const { series, lane, width, height, pad, colors } = d;
	const rule = ruler(series, width, pad);
	const { y, foot } = scale(series, lane, height, pad);
	const xs = series.starts.map(rule.x);
	const end = rule.x(series.duration);
	const color = colors[lane.channel];
	ctx.clearRect(0, 0, width, height);
	ctx.save();
	ctx.beginPath();
	ctx.rect(pad.l, 0, width - pad.l - pad.r, height);
	ctx.clip();
	ctx.lineJoin = 'round';
	const values = series[lane.channel];
	/** Draws the line between two samples. */
	const trace = (list: readonly (number | null)[], [from, to]: readonly [number, number]) => {
		ctx.moveTo(xs[from], y(list[from]!));
		for (let i = from + 1; i <= to; i++) ctx.lineTo(xs[i], y(list[i]!));
	};
	if (lane.kind === 'zones') {
		values.forEach((value, i) => {
			if (value === null) return;
			const zone = d.zoneOf?.(value);
			ctx.fillStyle = zone ? colors[`zone${zone}` as keyof ChartColors] : color;
			const next = xs[i + 1] ?? end;
			ctx.fillRect(xs[i], y(value), Math.max(0.8, next - xs[i] + 0.4), foot - y(value));
		});
	} else {
		const runs = readRuns(values);
		if (lane.kind === 'area') {
			ctx.globalAlpha = 0.28;
			ctx.fillStyle = color;
			for (const run of runs) {
				ctx.beginPath();
				trace(values, run);
				ctx.lineTo(xs[run[1]], foot);
				ctx.lineTo(xs[run[0]], foot);
				ctx.fill();
			}
			ctx.globalAlpha = 1;
		}
		ctx.beginPath();
		for (const run of runs) trace(values, run);
		ctx.strokeStyle = color;
		ctx.lineWidth = 1.75;
		ctx.stroke();
	}
	if (lane.target) {
		ctx.beginPath();
		for (const run of readRuns(series.target)) trace(series.target, run);
		ctx.strokeStyle = colors.ink;
		ctx.lineWidth = 1.5;
		ctx.setLineDash([5, 4]);
		ctx.stroke();
		ctx.setLineDash([]);
	}
	if (d.range) {
		const [from, to] = [rule.x(d.range.from), rule.x(d.range.to)];
		ctx.globalAlpha = 0.72;
		ctx.fillStyle = lane.kind === 'zones' ? colors.flat : colors.surface;
		ctx.fillRect(0, 0, from, foot);
		ctx.fillRect(to, 0, width - to, foot);
		ctx.globalAlpha = 1;
		ctx.fillStyle = colors.ink;
		for (const edge of [from, to]) ctx.fillRect(edge - 0.75, pad.t - 4, 1.5, foot - pad.t + 4);
	}
	ctx.restore();
	if (!d.axis) return;
	ctx.font = `500 12px ${d.font}`;
	ctx.fillStyle = colors.muted;
	ctx.textBaseline = 'alphabetic';
	for (const { x, label } of rule.ticks) {
		const wide = ctx.measureText(label).width;
		ctx.fillText(label, Math.min(width - wide, Math.max(0, x - wide / 2)), height - 5);
	}
}
