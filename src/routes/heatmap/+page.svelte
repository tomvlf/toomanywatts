<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { readHeatmap, selectedSport } from '$lib/composition';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	let sport = $state(selectedSport.id);
	/**
	 * Render the worker's north-up 120 x 72 grid at five pixels per cell. Opacity is
	 * relative to the busiest cell in this selection, not comparable across sports.
	 */
	function draw(canvas: HTMLCanvasElement, counts: number[]) {
		const context = canvas.getContext('2d');
		if (!context) return;
		const max = Math.max(...counts);
		context.fillStyle = '#154fbf';
		counts.forEach((count, i) => {
			if (!count) return;
			context.globalAlpha = 0.45 + (0.55 * count) / max;
			context.fillRect((i % 120) * 5, Math.floor(i / 120) * 5, 5, 5);
		});
	}
</script>

<h1>Heatmap</h1>
<div class="training-fields"><SportPicker bind:value={sport} /></div>
{#await readHeatmap(sport)}<p>Reading tracks...</p>
{:then result}
	{#if !result.ok}<p role="alert">{result.error}</p>
	{:else if !result.value.total}<p>No GPS points for this sport yet.</p>
	{:else}
		<p>{result.value.total} GPS points. Darker areas have more samples. North is up.</p>
		{#key result.value}
			<canvas
				width="600"
				height="360"
				use:draw={result.value.counts}
				aria-label="GPS sample density"
			></canvas>
		{/key}
		{#if result.value.segments !== undefined}<p>
				Continuous segments: {result.value.segments}
			</p>{/if}
		{#if result.value.climbs !== undefined}<p>Uphill spans: {result.value.climbs}</p>{/if}
	{/if}
{/await}

<style>
	canvas {
		width: 100%;
		background: white;
	}
</style>
