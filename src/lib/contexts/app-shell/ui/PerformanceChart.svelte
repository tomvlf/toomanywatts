<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import ChartTable from './ChartTable.svelte';

	// Column zero is elapsed seconds for efforts or Unix seconds for dated training load.
	// Each subsequent column must align with its label and the same x coordinates.
	// With a table caption, the same data is also offered as a sortable table (DESIGN.md rule 6).
	let {
		data,
		labels,
		time = false,
		table
	}: { data: uPlot.AlignedData; labels: string[]; time?: boolean; table?: string } = $props();
	let host: HTMLDivElement;
	let failure = $state('');
	/** Lazy-load one canvas chart per mounted data set and release it when the route changes. */
	onMount(() => {
		// Navigation can destroy the component before the dynamic import resolves.
		let disposed = false;
		let chart: uPlot | undefined;
		/** Size against the actual chart host so changes in available layout width are respected. */
		const size = () => ({ width: host.clientWidth, height: 220 });
		const resize = new ResizeObserver(() => chart?.setSize(size()));
		const colors = ['#154fbf', '#087362', '#a2380b'];
		import('uplot')
			.then(({ default: Plot }) => {
				if (disposed) return;
				chart = new Plot(
					{
						...size(),
						scales: { x: { time } },
						series: [
							{ label: time ? 'Date' : 'Seconds' },
							...labels.map((label, i) => ({ label, stroke: colors[i], width: 2 }))
						]
					},
					data,
					host
				);
				resize.observe(host);
			})
			.catch((reason) => (failure = `Chart unavailable: ${String(reason)}`));
		return () => {
			disposed = true;
			resize.disconnect();
			chart?.destroy();
		};
	});
</script>

<div bind:this={host} aria-hidden="true"></div>
{#if failure}<p role="alert">{failure}</p>{/if}
{#if table}<ChartTable {data} {labels} {time} caption={table} />{/if}

<style>
	div {
		min-width: 0;
		width: 100%;
		min-height: 245px;
		margin-block: 1rem;
	}
</style>
