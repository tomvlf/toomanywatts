<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { Result } from '$lib/shared-kernel/types';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import type { WorkoutCatalogDto } from '$lib/contexts/workouts/application/dto';
	import WorkoutTile from '$lib/contexts/workouts/ui/WorkoutTile.svelte';

	/**
	 * Catalog list of local and library workouts with compact block tiles: one tile per row
	 * shows the whole prescription at a glance. Tiles render from the stored steps, so local
	 * workouts answer offline and library workouts load their chunk on demand; a row that
	 * cannot load says so instead of drawing a guess. Thirty rows at a time keep low-power
	 * phones responsive.
	 */
	const PAGE = 30;
	let sport = $state<'ride' | 'run'>('ride');
	let difficulty = $state<'' | 'easy' | 'moderate' | 'hard'>('');
	let maxDuration = $state('');
	let shown = $state(PAGE);
	let result = $state<Result<WorkoutCatalogDto> | null>(null);
	let tiles = $state<Record<string, Promise<Result<WorkoutProfileDto>>>>({});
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
		const filter = {
			sport,
			...(difficulty && { difficulty }),
			...(maxDuration && { maxDuration: Number(maxDuration) })
		};
		let active = true;
		shown = PAGE;
		result = null;
		application()
			.then((app) => app.listCatalog(filter))
			.then((next) => {
				if (active) result = next;
			})
			.catch((error: unknown) => {
				if (active) result = { ok: false, error: String(error) };
			});
		return () => {
			active = false;
		};
	});

	/**
	 * Load one profile per visible row, cached whether it succeeds or fails. Local workouts
	 * answer offline; library rows fetch their chunk on demand and say so when they cannot.
	 * This runs before the rows render, so every visible row has its entry when drawn.
	 */
	$effect.pre(() => {
		void shown;
		if (!result?.ok) return;
		for (const item of result.value.items.slice(0, shown))
			tiles[item.id] ??= workoutProfile(item.id);
	});
</script>

<h1>Workouts</h1>
<p class="intro">
	Training stress is calibrated at your threshold, so the same workout scores the same for everyone.
	Open a workout to see its full target profile.
</p>
<form class="filters" onsubmit={(event) => event.preventDefault()}>
	<label>
		Sport
		<select bind:value={sport}>
			<option value="ride">Ride</option>
			<option value="run">Run</option>
		</select>
	</label>
	<label>
		Difficulty
		<select bind:value={difficulty}>
			<option value="">Any</option>
			<option value="easy">Easy</option>
			<option value="moderate">Moderate</option>
			<option value="hard">Hard</option>
		</select>
	</label>
	<label>
		Longest
		<select bind:value={maxDuration}>
			<option value="">Any length</option>
			<option value="45">45 min</option>
			<option value="60">60 min</option>
			<option value="90">90 min</option>
			<option value="120">2 hours</option>
		</select>
	</label>
</form>

{#if result === null}
	<p role="status">Loading workouts...</p>
{:else if !result.ok}
	<p role="alert">Couldn't load the workout list. {result.error}</p>
{:else}
	{#if !result.value.library.available}
		<p role="status" class="offline">
			Calibrated workouts aren't on this device yet. Connect to the internet once to load them;
			workouts saved here still work offline.
		</p>
	{/if}
	<p class="count" aria-live="polite">
		{result.value.items.length}
		{result.value.items.length === 1 ? 'workout matches' : 'workouts match'}
	</p>
	<ul>
		{#each result.value.items.slice(0, shown) as item (item.id)}
			<li>
				<a href={resolve('/workouts/[id]', { id: item.id })}>
					<span class="details">
						<span class="name">{item.title}</span>
						<small>
							{item.emphasis ? emphasisLabels[item.emphasis] : 'Unclassified'},
							{Math.round(item.minutes)} min
						</small>
						<span class="badges">
							<span class="difficulty" data-difficulty={item.difficulty ?? 'unknown'}>
								{item.difficulty ? labels[item.difficulty] : '--'}
							</span>
							<span class="tss">
								<strong>{item.estimatedTss === null ? '--' : Math.round(item.estimatedTss)}</strong>
								TSS
							</span>
						</span>
					</span>
					<span class="tile">
						{#await tiles[item.id] then profile}
							{#if profile.ok}
								<WorkoutTile profile={profile.value} label="{item.title} blocks" />
							{:else}
								<span class="unavailable" role="img" aria-label="Profile unavailable">
									<span>Profile not on this device yet</span>
								</span>
							{/if}
						{/await}
					</span>
				</a>
			</li>
		{:else}
			<li class="empty">No workouts match. Try a longer duration or any difficulty.</li>
		{/each}
	</ul>
	{#if result.value.items.length > shown}
		<button type="button" onclick={() => (shown += PAGE)}>Show more workouts</button>
	{/if}
{/if}

<style>
	.intro {
		color: #435977;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.25rem;
		margin: 1rem 0;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	select {
		min-height: 2.75rem;
		font: inherit;
	}
	.count {
		color: #435977;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		border-bottom: 1px solid #cad6e6;
	}
	a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(10rem, 14rem);
		gap: 1rem;
		align-items: center;
		padding: 0.75rem 0.25rem;
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	a:hover .name {
		text-decoration: underline;
	}
	a:focus-visible {
		outline: 3px solid #154fbf;
		outline-offset: -3px;
	}
	.details {
		display: grid;
		gap: 0.2rem;
	}
	small {
		color: #435977;
	}
	.badges {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		font-variant-numeric: tabular-nums;
	}
	.difficulty {
		min-width: 5.5rem;
		padding: 0.1rem 0.5rem;
		border: 2px solid #168976;
		border-radius: 999px;
		text-align: center;
		font-size: 0.9rem;
		font-weight: 650;
		color: #0d5c4f;
	}
	.difficulty[data-difficulty='moderate'] {
		border-color: #154fbf;
		background: linear-gradient(90deg, #dbe6fb 50%, white 50%);
		color: #0f3b8f;
	}
	.difficulty[data-difficulty='hard'] {
		border-color: #154fbf;
		background: #154fbf;
		color: white;
	}
	.difficulty[data-difficulty='unknown'] {
		border-color: #8a9bb3;
		color: #435977;
	}
	.tss {
		color: #435977;
	}
	.tss strong {
		color: #1b2a41;
		font-size: 1.15rem;
	}
	.tile {
		min-width: 0;
	}
	.unavailable {
		display: grid;
		place-items: center;
		min-height: 3rem;
		padding: 0 0.5rem;
		border: 1px solid #cad6e6;
		border-radius: 4px;
		color: #435977;
		font-size: 0.8rem;
		text-align: center;
	}
	.offline {
		padding: 0.75rem 1rem;
		border-inline-start: 4px solid #b35c00;
		background: #fff6ea;
	}
	.empty {
		padding: 1rem 0;
	}
	button {
		margin-top: 1rem;
		min-height: 2.75rem;
	}
	@media (max-width: 480px) {
		a {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
