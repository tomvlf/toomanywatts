// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';

/**
 * The test pipeline externalizes the `svelte` runtime, so Node's export conditions resolve it
 * to the server entry while components compile for the client. These two mocks point the
 * runtime back at the real client build so components genuinely mount; the canvas itself is
 * covered by the workouts e2e suite, and uPlot (which needs a real 2D canvas context) is
 * replaced by a recorder asserting on the options and data it receives.
 */
vi.mock('svelte', async () => {
	const { createRequire } = await import('node:module');
	const clientEntry = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/index-client.js');
	return await import(clientEntry);
});
vi.mock('svelte/internal/init-operations', async () => {
	const { createRequire } = await import('node:module');
	const real = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/internal/init-operations.js');
	return await import(real);
});

type RecordedOptions = {
	series: { show?: boolean; label?: string }[];
	bands: { series: [number, number]; fill: string }[];
	scales: { y: { range: () => [number, number] } };
	hooks: { setCursor: ((u: unknown) => void)[] };
};
type RecordedPlot = { options: RecordedOptions; data: (number | null)[][]; destroyed: boolean };

const plots: RecordedPlot[] = [];
vi.mock('uplot', () => ({
	default: class {
		destroyed = false;
		constructor(
			public options: RecordedOptions,
			public data: (number | null)[][]
		) {
			plots.push(this as unknown as RecordedPlot);
		}
		setSize() {}
		destroy() {
			this.destroyed = true;
		}
	}
}));

// vitest hoists vi.mock above these imports, so the component receives the client runtime.
import { flushSync, mount, unmount } from 'svelte';
import type { WorkoutProfileDto } from '../application/queries/workout-profile';
import { targetLineColor } from './viz/palette';
import WorkoutProfileChart from './WorkoutProfileChart.svelte';

/** Percent ride fixture: warmup at 50%, 100% blocks, calibrated zone bands. */
const ride: WorkoutProfileDto = {
	id: 'fixture',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 240,
	samples: Array.from({ length: 240 }, (_, t) => ({
		t,
		target: { watts: null, percent: t < 60 ? 50 : 100, pace: null, hr: null },
		value: t < 60 ? 50 : 100,
		zone: t < 60 ? 1 : 4
	})),
	segments: [],
	bands: [
		{ zone: 1, from: 0, to: 55 },
		{ zone: 2, from: 55, to: 76 },
		{ zone: 3, from: 76, to: 91 },
		{ zone: 4, from: 91, to: 106 },
		{ zone: 5, from: 106, to: 121 },
		{ zone: 6, from: 121, to: 151 },
		{ zone: 7, from: 151, to: null }
	]
};

/** Mount into a private host and let the lazy uPlot import settle. */
async function render(props: {
	profile: WorkoutProfileDto;
	actual?: { t: readonly number[]; value: readonly (number | null)[] };
}) {
	const host = document.createElement('section');
	document.body.appendChild(host);
	const before = plots.length;
	const component = mount(WorkoutProfileChart, { target: host, props });
	for (let i = 0; i < 40 && plots.length === before; i++)
		await new Promise((r) => setTimeout(r, 0));
	flushSync();
	const plot = plots[before]!;
	return {
		host,
		plot,
		done() {
			unmount(component);
			host.remove();
			return plot.destroyed;
		}
	};
}

it('draws a stepped target series with one translucent band per zone', async () => {
	const chart = await render({ profile: ride });
	expect(chart.plot.data).toHaveLength(10); // Timeline, 8 band edges, target.
	expect(chart.plot.data[0]).toHaveLength(241); // The final second holds to the end.
	expect(chart.plot.data[9]!.every((value) => value === 50 || value === 100)).toBe(true);
	expect(chart.plot.options.bands).toHaveLength(7);
	expect(chart.plot.options.bands[3]!.series).toEqual([4, 5]);
	expect(chart.plot.options.bands[3]!.fill).toMatch(/^rgba\(/);
	expect(chart.plot.options.scales.y.range()[0]).toBe(0);
	expect(chart.host.querySelector('.canvas')!.getAttribute('aria-label')).toBe(
		'Prescribed target profile'
	);
	expect(chart.done()).toBe(true);
});

it('keeps the legend keyboard-operable with its pressed state on the buttons', async () => {
	const chart = await render({ profile: ride });
	const button = chart.host.querySelector<HTMLButtonElement>('.legend button')!;
	expect(button.textContent).toContain('Target');
	expect(button.getAttribute('aria-pressed')).toBe('true');
	expect([...chart.host.querySelectorAll('.legend button')]).toHaveLength(1);
	// One chip per zone explains the band colours behind the line.
	expect([...chart.host.querySelectorAll('.zones > span')]).toHaveLength(7);
	expect(chart.done()).toBe(true);
});

it('reports the prescribed second under the cursor in the hover readout', async () => {
	const chart = await render({ profile: ride });
	chart.plot.options.hooks.setCursor[0]!({
		cursor: { idx: 90 },
		data: [ride.samples.map((sample) => sample.t)]
	});
	flushSync();
	expect(chart.host.querySelector('.hover')!.textContent).toBe('1:30 · 100% · Z4');
	chart.plot.options.hooks.setCursor[0]!({ cursor: { idx: null }, data: [] });
	flushSync();
	expect(chart.host.querySelector('.hover')).toBeNull();
	expect(chart.done()).toBe(true);
});

it('toggles the target line off from the legend and rebuilds the canvas', async () => {
	const chart = await render({ profile: ride });
	expect(chart.plot.options.series[9]).toMatchObject({
		label: 'Target',
		show: true,
		stroke: targetLineColor
	});
	const button = chart.host.querySelector<HTMLButtonElement>('.legend button')!;
	button.click();
	flushSync();
	const before = plots.length;
	for (let i = 0; i < 40 && plots.length === before; i++)
		await new Promise((r) => setTimeout(r, 0));
	const rebuilt = plots[before]!;
	expect(rebuilt).not.toBe(chart.plot);
	expect(chart.plot.destroyed).toBe(true);
	expect(rebuilt.options.series[9]!.show).toBe(false);
	expect(button.getAttribute('aria-pressed')).toBe('false');
	expect(chart.done()).toBe(true);
});

it('overlays the measured series on its own timeline for the ride page', async () => {
	const chart = await render({ profile: ride, actual: { t: [0, 30, 60], value: [52, 48, 104] } });
	// The measured timeline drives the chart; the target is read at each measured second.
	expect(chart.plot.data[0]).toEqual([0, 30, 60]);
	expect(chart.plot.data[9]).toEqual([50, 50, 100]);
	expect(chart.plot.data[10]).toEqual([52, 48, 104]);
	expect(chart.plot.options.series.at(-1)!.label).toBe('Actual');
	const labels = [...chart.host.querySelectorAll<HTMLButtonElement>('.legend button')].map(
		(button) => button.textContent?.trim()
	);
	expect(labels).toEqual(['Target', 'Actual']);
	expect(chart.done()).toBe(true);
});

it('thins long workouts to the point cap and says so', async () => {
	const long: WorkoutProfileDto = {
		...ride,
		seconds: 6000,
		samples: Array.from({ length: 6000 }, (_, t) => ({
			t,
			target: { watts: null, percent: 80, pace: null, hr: null },
			value: 80,
			zone: 3
		}))
	};
	const chart = await render({ profile: long });
	expect(chart.plot.data[0]!.length).toBeLessThanOrEqual(1801);
	expect(chart.host.querySelector('.capped')!.textContent).toContain('thinned');
	expect(chart.done()).toBe(true);
});

it('destroys the canvas when the page unmounts', async () => {
	const chart = await render({ profile: ride });
	expect(chart.done()).toBe(true);
});

it('steps the readout from the keyboard as a slider, leaving other keys alone', async () => {
	const chart = await render({ profile: ride });
	const slider = chart.host.querySelector<HTMLElement>('[role="slider"]')!;
	expect(slider.tabIndex).toBe(0);
	expect(slider.getAttribute('aria-valuetext')).toBe('Before the first step');
	// Without segments the arrows move by a twentieth of the 240 s workout.
	slider.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, bubbles: true })
	);
	flushSync();
	expect(slider.getAttribute('aria-valuenow')).toBe('11');
	expect(slider.getAttribute('aria-valuetext')).toBe('0:11 · 50% · Z1');
	expect(chart.host.querySelector('.hover')!.textContent).toBe('0:11 · 50% · Z1');
	const end = new KeyboardEvent('keydown', { key: 'End', cancelable: true, bubbles: true });
	slider.dispatchEvent(end);
	flushSync();
	expect(end.defaultPrevented).toBe(true);
	expect(slider.getAttribute('aria-valuetext')).toBe('3:59 · 100% · Z4');
	const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true });
	slider.dispatchEvent(tab);
	expect(tab.defaultPrevented).toBe(false);
	// The readout is not a live region; the slider value text speaks for keyboard moves.
	expect(chart.host.querySelector('[role="status"]')).toBeNull();
	expect(chart.done()).toBe(true);
});
