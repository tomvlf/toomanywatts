<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { Result } from '$lib/shared-kernel/types';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import type { WorkoutCatalogItemDto, WorkoutDto } from '$lib/contexts/workouts/application/dto';
	import WorkoutProfileChart from '$lib/contexts/workouts/ui/WorkoutProfileChart.svelte';
	import WorkoutProfileTable from '$lib/contexts/workouts/ui/WorkoutProfileTable.svelte';
	import { stepDuration } from '$lib/contexts/workouts/ui/duration';

	/**
	 * One workout: the prescribed target profile on a uPlot canvas, the steps as a table and
	 * the calibrated metadata. Without a known FTP the ride axis stays % of threshold and
	 * run paces invert (faster up); nothing is invented. Loading the page saves a library
	 * workout locally, so it opens offline afterwards.
	 */
	let id = $derived(page.params.id ?? '');

	let workout = $state<Result<WorkoutDto> | null>(null);
	let profile = $state<Result<WorkoutProfileDto> | null>(null);
	let entry = $state<WorkoutCatalogItemDto | null>(null);

	const labels = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' } as const;
	const emphasisLabels: Record<string, string> = {
		recovery: 'Recovery',
		endurance: 'Endurance',
		tempo: 'Tempo',
		sweetspot: 'Sweet spot',
		threshold: 'Threshold',
		vo2: 'VO2 max',
		anaerobic: 'Anaerobic',
		test: 'Fitness test'
	};

	$effect(() => {
		void id;
		let active = true;
		workout = profile = entry = null;
		void (async () => {
			const app = await application();
			const opened = await app.get(id);
			if (!active) return;
			workout = opened;
			// The calibrated row (TSS at threshold, IF, difficulty, emphasis) comes from the
			// catalog; local workouts honestly keep null load estimates.
			if (opened.ok) {
				const catalog = await app.listCatalog({ sport: opened.value.sport });
				if (!active) return;
				entry = catalog.ok ? (catalog.value.items.find((item) => item.id === id) ?? null) : null;
			}
			const sampled = await workoutProfile(id);
			if (active) profile = sampled;
		})();
		return () => {
			active = false;
		};
	});
</script>

<a href={resolve('/workouts')}>Workouts</a>
{#if workout === null}
	<p role="status">Opening workout...</p>
{:else if !workout.ok}
	<p role="alert">Couldn't open the workout. {workout.error}</p>
{:else}
	<h1>{workout.value.name}</h1>
	<p>{workout.value.sportLabel} / {Math.round(workout.value.minutes)} min</p>

	<section aria-labelledby="metadata-heading">
		<h2 id="metadata-heading">Training load</h2>
		<dl>
			<div>
				<dt>TSS at threshold</dt>
				<dd>{entry?.estimatedTss == null ? '--' : Math.round(entry.estimatedTss)}</dd>
			</div>
			<div>
				<dt>Intensity factor</dt>
				<dd>{entry?.if == null ? '--' : Math.round(entry.if * 1000) / 1000}</dd>
			</div>
			<div>
				<dt>Difficulty</dt>
				<dd>{entry?.difficulty ? labels[entry.difficulty] : '--'}</dd>
			</div>
			<div>
				<dt>Emphasis</dt>
				<dd>{entry?.emphasis ? emphasisLabels[entry.emphasis] : '--'}</dd>
			</div>
		</dl>
	</section>

	<section aria-labelledby="profile-heading">
		<h2 id="profile-heading">Target profile</h2>
		{#if profile === null}
			<p role="status">Sampling the target profile...</p>
		{:else if profile.ok}
			<WorkoutProfileChart profile={profile.value} label="{workout.value.name} target profile" />
		{:else}
			<p role="alert">The target profile is unavailable. {profile.error}</p>
		{/if}
	</section>

	<section aria-labelledby="steps-heading">
		<h2 id="steps-heading">Steps</h2>
		{#if profile === null}
			<p role="status">Sampling the steps...</p>
		{:else if profile.ok}
			<WorkoutProfileTable profile={profile.value} />
		{:else}
			<!-- Without a sampled profile, still list what the workout prescribes. -->
			<ol>
				{#each workout.value.steps as step, index (index)}
					<li>{stepDuration(step.minutes)} at {workout.value.targets[index]}</li>
				{/each}
			</ol>
		{/if}
	</section>
{/if}

<style>
	h1 {
		overflow-wrap: anywhere;
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 2rem;
	}
	dl div {
		display: grid;
		gap: 0.15rem;
	}
	dt {
		font-size: 0.85rem;
		color: #435977;
	}
	dd {
		margin: 0;
		font-size: 1.2rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
</style>
