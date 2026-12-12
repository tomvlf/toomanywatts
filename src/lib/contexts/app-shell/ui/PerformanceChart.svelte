<script lang="ts">
	import { onMount } from 'svelte';
	import type uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';

	let {
		data,
		labels,
		time = false
	}: { data: uPlot.AlignedData; labels: string[]; time?: boolean } = $props();
	let host: HTMLDivElement;
	let failure = $state('');
	onMount(() => {
		let disposed = false;
		let chart: uPlot | undefined;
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

<style>
	div {
		min-width: 0;
		width: 100%;
		min-height: 245px;
		margin-block: 1rem;
	}
</style>
