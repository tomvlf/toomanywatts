// SPDX-License-Identifier: Apache-2.0
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { actualLineColor, targetLineColor, zoneFill } from './palette';
import {
	axisRange,
	axisUnit,
	bandEdges,
	formatClock,
	formatTick,
	formatValue,
	nearestSample,
	targetSeries
} from './profile-chart';

type UPlotClass = typeof import('uplot');

/** Measured overlay for the ride page; its timestamps drive the timeline when present. */
export type ActualSeries = Readonly<{ t: readonly number[]; value: readonly (number | null)[] }>;
export type ChartVisibility = Readonly<{ target: boolean; actual: boolean }>;

/** The ride page owns the timeline when it overlays its measurements. */
export function chartTimeline(
	profile: WorkoutProfileDto,
	actual: ActualSeries | null
): { t: readonly number[]; target: readonly (number | null)[] } {
	const series = targetSeries(profile);
	if (!actual) return { t: series.t, target: series.value };
	return {
		t: actual.t,
		target: actual.t.map((t) => nearestSample(profile, t)?.value ?? null)
	};
}

/** uPlot's aligned data: the timeline, one constant column per zone boundary, then the lines. */
export function chartData(profile: WorkoutProfileDto, actual: ActualSeries | null) {
	const { t, target } = chartTimeline(profile, actual);
	const edges = bandEdges(profile);
	return [
		[...t],
		...edges.map((edge) => t.map(() => edge)),
		[...target],
		...(actual ? [actual.value.map((value) => value)] : [])
	];
}

/** Text under the cursor: elapsed time, prescribed target and its zone, or empty when off-chart. */
export function cursorHover(profile: WorkoutProfileDto, t: number | null | undefined): string {
	if (t === null || t === undefined) return '';
	const sample = nearestSample(profile, t);
	if (!sample) return '';
	const zone = sample.zone === null ? '' : ` · Z${sample.zone}`;
	return `${formatClock(sample.t)} · ${formatValue(profile, sample.value)}${zone}`;
}

/**
 * Full uPlot options for the profile chart. Zone bands are one translucent fill between each
 * pair of invisible constant boundary series; the target line is stepped with a soft fill so
 * ramps read as slopes and blocks as plateaus. The y range is fixed and inverted for paces.
 */
export function chartOptions(
	profile: WorkoutProfileDto,
	actual: ActualSeries | null,
	visibility: ChartVisibility,
	klass: UPlotClass | undefined
) {
	return {
		legend: { show: false },
		cursor: { drag: { x: false, y: false } },
		scales: { y: { range: () => [...axisRange(profile)] as [number, number] } },
		axes: [
			{
				label: 'time',
				values: (_u: unknown, values: (number | null | undefined)[]) =>
					values.map((value) => (value == null ? '' : formatClock(value)))
			},
			{
				label: axisUnit(profile),
				size: 56,
				values: (_u: unknown, values: (number | null | undefined)[]) =>
					values.map((value) => formatTick(profile, value ?? null))
			}
		],
		// One invisible constant series per zone boundary; uPlot fills a translucent band
		// between each pair behind the target line.
		bands: profile.bands.map((band, index) => ({
			series: [index + 1, index + 2] as [number, number],
			fill: zoneFill(band.zone)
		})),
		series: [
			{},
			...bandEdges(profile).map(() => ({
				show: true,
				stroke: 'transparent',
				width: 1,
				points: { show: false }
			})),
			{
				label: 'Target',
				show: visibility.target,
				stroke: targetLineColor,
				width: 2,
				fill: 'rgba(18, 57, 94, 0.15)',
				spanGaps: false,
				points: { show: false },
				paths: klass?.paths?.stepped?.({ extend: true })
			},
			...(actual
				? [
						{
							label: 'Actual',
							show: visibility.actual,
							stroke: actualLineColor,
							width: 2,
							spanGaps: true,
							points: { show: false }
						}
					]
				: [])
		]
	};
}
