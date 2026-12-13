<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import {
		cursorHover,
		chartData,
		chartOptions,
		type ActualSeries,
		type ChartVisibility
	} from './viz/uplot-config';
	import { nearestSample } from './viz/profile-chart';
	import { keyboardTime } from './viz/profile-table';

	type UPlot = import('uplot');
	type UPlotClass = typeof import('uplot');
	type UPlotData = import('uplot').AlignedData;

	/**
	 * The canvas half of the profile chart. The parent remounts it (keyed) whenever the
	 * profile or legend toggles change, so this component only owns the lazy uPlot load,
	 * the resize handling and the hover readout. uPlot loads as its own chunk, never in the
	 * first-load budget; nothing animates, so reduced motion is respected by design.
	 * Keyboard users get the same readout through the slider pattern: arrows jump between
	 * steps, Home and End to the ends, and the value text is what the cursor would show.
	 */
	let {
		profile,
		actual = null,
		visibility,
		label
	}: {
		profile: WorkoutProfileDto;
		actual?: ActualSeries | null;
		visibility: ChartVisibility;
		label: string;
	} = $props();

	let container: HTMLDivElement;
	let plot: UPlot | undefined;
	let hover = $state('');
	let cursorT = $state<number | null>(null);

	function onkeydown(event: KeyboardEvent) {
		const t = keyboardTime(profile, cursorT, event.key);
		if (t === null) return;
		event.preventDefault();
		cursorT = t;
		hover = cursorHover(profile, t);
		// Move the drawn cursor too, so sighted keyboard users see where the readout points.
		const value = nearestSample(profile, t)?.value;
		if (plot && typeof plot.setCursor === 'function')
			plot.setCursor({
				left: plot.valToPos(t, 'x'),
				top: value === null || value === undefined ? 0 : plot.valToPos(value, 'y')
			});
	}

	onMount(() => {
		let disposed = false;
		const resize = () => plot?.setSize({ width: container.clientWidth || 600, height: 260 });
		window.addEventListener('resize', resize);
		void (async () => {
			// The published types use export=; the ESM build carries the class as its default.
			const mod = (await import('uplot')) as unknown as { default: UPlotClass };
			if (disposed || !container.isConnected) return;
			plot = new mod.default(
				{
					width: container.clientWidth || 600,
					height: 260,
					...chartOptions(profile, actual, visibility, mod.default),
					hooks: {
						setCursor: [
							(u: UPlot) => {
								const idx = u.cursor.idx;
								const t = idx == null ? null : (u.data[0][idx] as number);
								hover = cursorHover(profile, t);
								if (t !== null) cursorT = t;
							}
						]
					}
				},
				chartData(profile, actual) as unknown as UPlotData,
				container
			);
		})();
		return () => {
			disposed = true;
			window.removeEventListener('resize', resize);
			plot?.destroy();
			plot = undefined;
		};
	});
</script>

<div
	class="chart"
	role="slider"
	tabindex="0"
	aria-label="{label}. Arrow keys move between steps, Home and End go to the ends."
	aria-valuemin={0}
	aria-valuemax={profile.seconds}
	aria-valuenow={cursorT ?? 0}
	aria-valuetext={hover || 'Before the first step'}
	{onkeydown}
>
	<div class="canvas" bind:this={container} role="img" aria-label={label}></div>
</div>
<!-- Not a live region: mouse moves would chatter; the slider's value text speaks for keys. -->
{#if hover}<p class="hover">{hover}</p>{/if}
<p class="keys">Arrow keys move between steps; Home and End go to the ends.</p>

<style>
	.canvas {
		width: 100%;
	}
	.chart {
		border-radius: 4px;
	}
	.keys {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		margin: 0;
		font-size: 0.85rem;
		color: #435977;
	}
	/* The hint appears only while the chart has keyboard focus. */
	.chart:focus-visible ~ .keys {
		position: static;
		width: auto;
		height: auto;
		overflow: visible;
		clip: auto;
	}
	.hover {
		min-height: 1.4em;
		margin: 0.25rem 0;
		font-variant-numeric: tabular-nums;
	}
</style>
