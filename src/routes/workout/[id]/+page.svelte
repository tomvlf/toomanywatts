<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { stepDuration, workoutLength } from '$lib/contexts/workouts/ui/duration';
	// Reopen by library ID, not list position. The chat link references this ID, not the intervals.
	let id = $derived(page.params.id ?? '');
</script>

<a href={resolve('/library')}>Workout library</a>
{#await application().then((app) => app.get(id))}<p>Opening workout...</p>
{:then result}
	{#if result.ok}
		<h1>{result.value.name}</h1>
		<p>{result.value.sportLabel} / {workoutLength(result.value.minutes)}</p>
		<ol>
			{#each result.value.steps as step, i (i)}<li>
					{stepDuration(step.minutes)} at {result.value.targets[i]}
				</li>{/each}
		</ol>
		<a href={resolve(`/chat#workoutId=${encodeURIComponent(id)}`)}>Ask about this workout</a>
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}

<style>
	h1 {
		overflow-wrap: anywhere;
	}
</style>
