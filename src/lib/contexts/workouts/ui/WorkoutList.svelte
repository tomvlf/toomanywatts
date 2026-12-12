<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import type { WorkoutDto } from '../application/dto';
	function profile(canvas: HTMLCanvasElement, item: WorkoutDto) {
		const context = canvas.getContext('2d');
		if (!context) return;
		let x = 0;
		for (const step of item.steps) {
			const width = (step.minutes / item.minutes) * 300;
			context.fillStyle = step.percent >= 80 ? '#154fbf' : '#168976';
			context.fillRect(x, 100 - step.percent, width - 3, step.percent);
			x += width;
		}
	}
</script>

{#await application().then((app) => app.list())}<p>Loading workouts...</p>
{:then result}
	{#if result.ok}
		{#each result.value as item (item.id)}
			<a href={resolve('/workout/[id]', { id: item.id })}>
				<canvas width="300" height="100" aria-hidden="true" use:profile={item}></canvas>
				<span>{item.name}<small>{item.sport} / {item.steps.length} blocks</small></span><strong>
					{item.minutes} min
				</strong>
			</a>
		{:else}<p>No workouts on this device.</p>{/each}
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}

<style>
	a {
		display: grid;
		grid-template-columns: 20% 1fr auto;
		gap: 4%;
		padding: 1.25rem 1%;
		border-bottom: 1px solid #cad6e6;
		color: inherit;
		text-decoration: none;
		font-size: clamp(1rem, 2.5vw, 1.25rem);
	}
	small {
		display: block;
		font-weight: 450;
		color: #435977;
	}
	canvas {
		width: 100%;
		max-width: 150px;
	}
	strong {
		font-variant-numeric: tabular-nums;
	}
</style>
