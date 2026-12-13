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

	type UPlot = import('uplot');
	type UPlotClass = typeof import('uplot');
	type UPlotData = import('uplot').AlignedData;

	/**
	 * The canvas half of the profile chart. The parent remounts it (keyed) whenever the
	 * profile or legend toggles change, so this component only owns the lazy uPlot load,
	 * the resize handling and the hover readout. uPlot loads as its own chunk, never in the
	 * first-load budget; nothing animates, so reduced motion is respected by design.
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
								hover = cursorHover(profile, idx == null ? null : (u.data[0][idx] as number));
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

<div class="canvas" bind:this={container} role="img" aria-label={label}></div>
{#if hover}<p class="hover" role="status">{hover}</p>{/if}

<style>
	.canvas {
		width: 100%;
	}
	.hover {
		min-height: 1.4em;
		margin: 0.25rem 0;
		font-variant-numeric: tabular-nums;
	}
</style>
