<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import WorkoutList from '$lib/contexts/workouts/ui/WorkoutList.svelte';
</script>

<section>
	<h1>Pick a session</h1>
	<p>Preview a ride or run from your local library.</p>
	<a href={resolve('/library')}>Browse workouts</a>
	<svg viewBox="0 0 440 200" aria-hidden="true">
		{#each Array(16) as _, i (i)}
			<path
				transform={`translate(${i * 2} ${i * 6})`}
				d="M-10 140 C40 140 55 60 110 74 S175 150 244 57 S330 88 450 -10"
				fill="none"
				stroke="#60edd1"
				stroke-width="2"
			/>
		{/each}
	</svg>
</section>
<h2>Built-in workouts</h2>
<WorkoutList />

<style>
	section {
		background: #16366a;
		color: white;
		padding: clamp(1.5rem, 4vw, 3rem);
		border-radius: 1.2rem;
		position: relative;
		overflow: hidden;
		margin-bottom: 2rem;
	}
	a {
		background: #60edd1;
		color: #102952;
		padding: 0 1rem;
		border-radius: 0.45rem;
		text-decoration: none;
	}
	svg {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 43%;
		pointer-events: none;
	}
	@media (max-width: 800px) {
		svg {
			position: relative;
			width: 100%;
			height: 75px;
			margin-bottom: -1.6rem;
			display: block;
		}
	}
</style>
