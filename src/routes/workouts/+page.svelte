<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { Result } from '$lib/shared-kernel/types';
	import { getSport, SPORTS } from '$lib/shared-kernel/sports';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import type { WorkoutCatalogDto } from '$lib/contexts/workouts/application/dto';
	import WorkoutTile from '$lib/contexts/workouts/ui/WorkoutTile.svelte';
	import {
		activeFilterCount,
		defaultCatalogFilters,
		describeFilters,
		toCatalogFilter,
		type CatalogFilterState
	} from '$lib/contexts/workouts/ui/catalog-filters';

	/**
	 * Catalog list of local and library workouts with compact block tiles: one tile per row
	 * shows the whole prescription at a glance. Tiles render from the stored steps, so local
	 * workouts answer offline and library workouts load their chunk on demand; a row that
	 * cannot load says so instead of drawing a guess. Thirty rows at a time keep low-power
	 * phones responsive. Filters live in one customize drawer (a modal dialog: focus moves in,
	 * Escape closes, focus returns to the opener) so the list keeps the whole phone screen.
	 */
	const PAGE = 30;
	let filters = $state<CatalogFilterState>({ ...defaultCatalogFilters });
	let drawer = $state<HTMLDialogElement>();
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
		const filter = toCatalogFilter(filters);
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

	const active = $derived(activeFilterCount(filters));
	/** The sport's name inside a sentence, e.g. "run"; an unknown ID is shown as is. */
	const sportName = (id: string) => {
		const found = getSport(id);
		return found.ok ? found.value.label.toLowerCase() : id;
	};
</script>

<h1>Workouts</h1>
<p class="intro">
	Training stress is calibrated at your threshold, so the same workout scores the same for everyone.
	Open a workout to see its full target profile.
</p>
<div class="toolbar">
	<p class="summary">{describeFilters(filters)}</p>
	<button
		type="button"
		class="customize"
		aria-haspopup="dialog"
		onclick={() => drawer?.showModal()}
	>
		Customize{active ? ` (${active})` : ''}
	</button>
</div>

<!-- closedby="any": a backdrop tap closes where supported; Escape and Done close everywhere. -->
<dialog class="drawer" aria-labelledby="catalog-drawer-heading" closedby="any" bind:this={drawer}>
	<form method="dialog" class="filters">
		<h2 id="catalog-drawer-heading">Customize list</h2>
		<label>
			Sport
			<select bind:value={filters.sport}>
				{#each Object.values(SPORTS) as option (option.id)}
					<option value={option.id}>{option.label}</option>
				{/each}
			</select>
		</label>
		<label>
			Difficulty
			<select bind:value={filters.difficulty}>
				<option value="">Any</option>
				<option value="easy">Easy</option>
				<option value="moderate">Moderate</option>
				<option value="hard">Hard</option>
			</select>
		</label>
		<label>
			Longest
			<select bind:value={filters.maxDuration}>
				<option value="">Any length</option>
				<option value="45">45 min</option>
				<option value="60">60 min</option>
				<option value="90">90 min</option>
				<option value="120">2 hours</option>
			</select>
		</label>
		<div class="actions">
			{#if active}
				<button
					type="button"
					onclick={() => (filters = { ...defaultCatalogFilters, sport: filters.sport })}
				>
					Clear filters
				</button>
			{/if}
			<button>Done</button>
		</div>
	</form>
</dialog>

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
				<a class="row" href={resolve('/workouts/[id]', { id: item.id })}>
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
			<li class="empty">
				{#if active}
					No workouts match. Try a longer duration or any difficulty.
				{:else}
					<strong>No {sportName(filters.sport)} workouts here yet.</strong>
					Build one in the <a href={resolve('/editor')}>workout editor</a>{result.value.library
						.available
						? '.'
						: ', or connect once to load the calibrated library.'}
				{/if}
			</li>
		{/each}
	</ul>
	{#if result.value.items.length > shown}
		<button type="button" class="more" onclick={() => (shown += PAGE)}>Show more workouts</button>
	{/if}
{/if}

<style>
	.intro {
		color: var(--color-muted);
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		margin: 1rem 0;
	}
	.summary {
		margin: 0;
	}
	button {
		min-height: 2.75rem;
	}
	/* Bottom sheet on phones, side panel on wide screens; no slide-in, so nothing to reduce. */
	.drawer {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		margin: auto 0 0;
		padding: 1.25rem;
		border: 0;
		border-radius: 1rem 1rem 0 0;
	}
	.drawer::backdrop {
		background: var(--color-shadow);
	}
	.filters {
		display: grid;
		gap: 1rem;
	}
	h2 {
		margin: 0;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		justify-content: end;
	}
	@media (min-width: 720px) {
		.drawer {
			width: 22rem;
			max-height: none;
			height: 100%;
			margin: 0 0 0 auto;
			border-radius: 1rem 0 0 1rem;
		}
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
		color: var(--color-muted);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		border-bottom: 1px solid var(--color-border-soft);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(10rem, 14rem);
		gap: 1rem;
		align-items: center;
		padding: 0.75rem 0.25rem;
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.row:hover .name {
		text-decoration: underline;
	}
	.row:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: -3px;
	}
	.details {
		display: grid;
		gap: 0.2rem;
	}
	small {
		color: var(--color-muted);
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
		border: 2px solid var(--color-ok);
		border-radius: 999px;
		text-align: center;
		font-size: 0.9rem;
		font-weight: 650;
		color: var(--color-ok-strong);
	}
	.difficulty[data-difficulty='moderate'] {
		border-color: var(--action);
		background: linear-gradient(90deg, var(--color-action-soft) 50%, var(--color-surface) 50%);
		color: var(--color-action-strong);
	}
	.difficulty[data-difficulty='hard'] {
		border-color: var(--action);
		background: var(--action);
		color: var(--color-on-action);
	}
	.difficulty[data-difficulty='unknown'] {
		border-color: var(--color-control-border-soft);
		color: var(--color-muted);
	}
	.tss {
		color: var(--color-muted);
	}
	.tss strong {
		color: var(--color-text-strong);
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
		border: 1px solid var(--color-border-soft);
		border-radius: 4px;
		color: var(--color-muted);
		font-size: 0.8rem;
		text-align: center;
	}
	.offline {
		padding: 0.75rem 1rem;
		border-inline-start: 4px solid var(--color-warn);
		background: var(--color-warn-soft);
	}
	.empty {
		padding: 1rem 0;
	}
	.empty strong {
		display: block;
		margin-bottom: 0.25rem;
	}
	.more {
		margin-top: 1rem;
	}
	@media (max-width: 480px) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
