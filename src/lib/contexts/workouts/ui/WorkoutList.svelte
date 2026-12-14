<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { cssColors } from '$lib/ui/css-color';
	import type { WorkoutDto } from '../application/dto';

	/**
	 * Draw a compact threshold profile for percentage workouts. Width encodes the share
	 * of total time; absolute targets have no comparable height without athlete calibration.
	 */
	function profile(canvas: HTMLCanvasElement, item: WorkoutDto) {
		const context = canvas.getContext('2d');
		if (!context) return;
		const c = cssColors(canvas, { hard: '--color-series-1', easy: '--color-series-2' });
		let x = 0;
		for (const step of item.steps) {
			if (step.percent === undefined) return;
			const width = (step.minutes / item.minutes) * 300;
			context.fillStyle = step.percent >= 80 ? c.hard : c.easy;
			context.fillRect(x, 100 - step.percent, width - 3, step.percent);
			x += width;
		}
	}
</script>

{#await application().then((app) => app.list())}<p>Loading workouts...</p>
{:then result}
	{#if result.ok}
		{#each result.value as item (item.id)}
			{@const relative = item.steps.every((step) => step.percent !== undefined)}
			<a class:relative href={resolve('/workout/[id]', { id: item.id })}>
				{#if relative}
					<canvas width="300" height="100" aria-hidden="true" use:profile={item}></canvas>
				{/if}
				<span>
					{item.name}
					<small>
						{item.sportLabel} / {item.steps.length}
						{item.steps.length === 1 ? 'block' : 'blocks'}
					</small>
					{#if !relative}
						<small>First target: {item.targets[0]}</small>
					{/if}
				</span><strong>
					{item.minutes} min
				</strong>
			</a>
		{:else}<p>No workouts on this device.</p>{/each}
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}

<style>
	a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		overflow-wrap: anywhere;
		gap: 4%;
		padding: 1.25rem 1%;
		border-bottom: 1px solid var(--color-border-soft);
		color: inherit;
		text-decoration: none;
		font-size: clamp(1rem, 2.5vw, 1.25rem);
	}
	small {
		display: block;
		font-weight: 450;
		color: var(--color-muted);
	}
	canvas {
		width: 100%;
		max-width: 150px;
	}
	.relative {
		grid-template-columns: 20% minmax(0, 1fr) auto;
	}
	strong {
		font-variant-numeric: tabular-nums;
	}
</style>
