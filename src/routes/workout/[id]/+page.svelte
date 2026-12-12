<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	let id = $derived(page.params.id ?? '');
</script>

<a href={resolve('/library')}>Workout library</a>
{#await application().then((app) => app.get(id))}<p>Opening workout...</p>
{:then result}
	{#if result.ok}
		<h1>{result.value.name}</h1>
		<p>{result.value.sport} / {result.value.minutes} min</p>
		<ol>
			{#each result.value.steps as step, i (i)}<li>
					{step.minutes} min at {step.percent}% of threshold {result.value.sport === 'Ride'
						? 'power'
						: 'speed'}
				</li>{/each}
		</ol>
		<a href={resolve(`/chat#workoutId=${encodeURIComponent(id)}`)}>Ask about this workout</a>
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}
