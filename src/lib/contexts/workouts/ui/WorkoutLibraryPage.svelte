<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { WorkoutCatalogDto, WorkoutCatalogItemDto } from '../application/dto';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import type { Result } from '$lib/shared-kernel/types';
	import WorkoutLibraryCard from './WorkoutLibraryCard.svelte';
	import {
		activeLibraryFilterCount,
		defaultLibraryFilters,
		describeLibraryFilters,
		filterLibraryItems,
		type LibraryFilterState
	} from './library-list';

	/**
	 * Workout library page: the reference-style layout pairs a persistent filter rail
	 * with a dense card grid and lazy block profiles. It reads the local application
	 * projection only, keeping the page offline and excluding any step data from this list.
	 */
	const PAGE = 30;
	let filters = $state<LibraryFilterState>({ ...defaultLibraryFilters });
	let shown = $state(PAGE);
	let result = $state<Result<WorkoutCatalogDto> | null>(null);
	let profiles = $state<Record<string, Promise<Result<WorkoutProfileDto>>>>({});
	let filterDetails = $state<HTMLDetailsElement>();

	/** Reference layout: filters are open in the desktop rail and disclosed on phones. */
	onMount(() => {
		if (filterDetails) filterDetails.open = window.matchMedia('(min-width: 701px)').matches;
	});

	/** Convert the rail duration option to application-compatible lower and upper bounds. */
	function durationBounds(duration: LibraryFilterState['duration']) {
		switch (duration) {
			case '30':
				return { maxDuration: 30 };
			case '45':
				return { minDuration: 30, maxDuration: 45 };
			case '60':
				return { minDuration: 45, maxDuration: 60 };
			case '90':
				return { minDuration: 60, maxDuration: 90 };
			case '120':
				return { minDuration: 90, maxDuration: 120 };
			default:
				return {};
		}
	}

	/** Load both sports for "All sports", or one sport for the selected rail option. */
	$effect(() => {
		const state = filters;
		let active = true;
		shown = PAGE;
		result = null;
		void (async () => {
			try {
				const app = await application();
				const difficulty = state.difficulty || undefined;
				const bounds = durationBounds(state.duration);
				const sports: readonly ('ride' | 'run')[] =
					state.sport ? [state.sport] : ['ride', 'run'];
				const loaded = await Promise.all(
					sports.map((sport) => app.listCatalog({ sport, difficulty, ...bounds }))
				);
				if (!active) return;
				const failed = loaded.find((catalog) => !catalog.ok);
				if (failed && !failed.ok) {
					result = failed;
					return;
				}
				const successful = loaded.filter(
					(catalog): catalog is { ok: true; value: WorkoutCatalogDto } => catalog.ok
				);
				const locals: WorkoutCatalogItemDto[] = [];
				const library: WorkoutCatalogItemDto[] = [];
				for (const catalog of successful) {
					for (const item of catalog.value.items) {
						const group = item.source === 'local' ? locals : library;
						if (!group.some((kept) => kept.id === item.id)) group.push(item);
					}
				}
				const items = [...locals, ...library];
				const libraryAvailable = successful.some((catalog) => catalog.value.library.available);
				const libraryError = successful.find(
					(catalog) => !catalog.value.library.available
				);
				result = {
					ok: true,
					value: {
						items,
						library: libraryAvailable
							? { available: true }
							: libraryError && !libraryError.value.library.available
								? { available: false, error: libraryError.value.library.error }
								: { available: false, error: 'The workout library is unavailable.' }
					}
				};
			} catch (cause) {
				if (active)
					result = { ok: false, error: `Cannot load the workout library: ${String(cause)}` };
			}
		})();
		return () => {
			active = false;
		};
	});

	const items = $derived(
		result?.ok ? filterLibraryItems(result.value.items, filters) : []
	);

	/** Cache one profile promise per visible card; failed and successful loads both stay memoized. */
	$effect.pre(() => {
		void shown;
		for (const item of items.slice(0, shown))
			profiles[item.id] ??= workoutProfile(item.id);
	});

	const active = $derived(activeLibraryFilterCount(filters));
</script>

<section class="library-page" aria-label="Calibrated workouts">
	<div class="heading">
		<div>
			<p class="eyebrow">Find your next session</p>
			<h1>Workout library</h1>
		</div>
		<div class="actions">
			<a class="button" href={resolve('/workouts')}>Browse catalog</a>
			<a class="button primary" href={resolve('/editor')}>Create workout</a>
		</div>
	</div>

	{#if result === null}
		<p role="status">Loading workouts...</p>
	{:else if !result.ok}
		<p role="alert">Couldn't load the workout library. {result.error}</p>
	{:else}
		{#if !result.value.library.available}
			<p role="status" class="offline">
				Calibrated workouts aren't on this device yet. Connect to the internet once to load them;
				workouts saved here still work offline.
			</p>
		{/if}
		<p class="toolbar">
			<span class="count" aria-live="polite">
			Showing {items.length} of {result.value.items.length} workouts ·
			{items.length === 1 ? '1 workout matches' : `${items.length} workouts match`}
			</span>
			<span class="summary">{describeLibraryFilters(filters)}</span>
		</p>

		<div class="library-layout">
			<details class="filter-panel" bind:this={filterDetails}>
				<summary>Filters &amp; sorting</summary>
				<div class="filter-body">
					<h2>Find a workout</h2>
					<label>
						Keywords
						<input type="search" bind:value={filters.search} placeholder="Name or category" />
					</label>
					<label>
						Category
						<select bind:value={filters.category}>
							<option value="">All categories</option>
							<option value="recovery">Recovery</option>
							<option value="endurance">Endurance</option>
							<option value="tempo">Tempo</option>
							<option value="sweetspot">Sweet spot</option>
							<option value="threshold">Threshold</option>
							<option value="vo2">VO2 max</option>
							<option value="anaerobic">Anaerobic</option>
							<option value="test">Fitness test</option>
						</select>
					</label>
					<label>
						Type
						<select bind:value={filters.type}>
							<option value="">All types</option>
							<option value="local">Local workout</option>
							<option value="library">Calibrated library</option>
						</select>
					</label>
					<label>
						Sport
						<select bind:value={filters.sport}>
							<option value="">All sports</option>
							<option value="ride">Ride</option>
							<option value="run">Run</option>
						</select>
					</label>
					<label>
						Difficulty
						<select bind:value={filters.difficulty}>
							<option value="">Any difficulty</option>
							<option value="easy">Easy</option>
							<option value="moderate">Moderate</option>
							<option value="hard">Hard</option>
						</select>
					</label>
					<label>
						Longest
						<select bind:value={filters.duration}>
							<option value="">Any duration</option>
							<option value="30">Under 30 min</option>
							<option value="45">30–45 min</option>
							<option value="60">45–60 min</option>
							<option value="90">60–90 min</option>
							<option value="120">90–120 min</option>
						</select>
					</label>
					<label>
						Sort by
						<select bind:value={filters.sort}>
							<option value="library">Library order</option>
							<option value="name">Name</option>
							<option value="duration">Duration</option>
							<option value="tss">TSS</option>
						</select>
					</label>
					<button
						type="button"
						class="clear"
						disabled={!active}
						onclick={() => (filters = { ...defaultLibraryFilters })}
					>
						Clear filters
					</button>
				</div>
			</details>

			<div class="library-results">
				<ul>
					{#each items.slice(0, shown) as item (item.id)}
						<WorkoutLibraryCard {item} profile={profiles[item.id]} />
					{:else}
						<li class="empty">
							<strong>No workouts match.</strong>
							<span>Clear or change the active filters.</span>
						</li>
					{/each}
				</ul>
				{#if items.length > shown}
					<button type="button" class="more" onclick={() => (shown += PAGE)}>
						Show more workouts
					</button>
				{/if}
			</div>
		</div>
	{/if}
</section>

<style>
	.library-page {
		min-width: 0;
	}
	.heading {
		display: flex;
		align-items: end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 1rem;
		margin-bottom: 1.25rem;
	}
	.eyebrow {
		margin: 0 0 0.35rem;
		color: #435977;
		font-weight: 750;
	}
	h1 {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.actions .button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 48px;
		padding: 0.65rem 1rem;
		border: 1px solid #d6e0eb;
		border-radius: 0.65rem;
		background: white;
		color: #102952;
		font-weight: 750;
		text-decoration: none;
	}
	.actions .primary {
		border-color: #154fbf;
		background: #154fbf;
		color: white;
	}
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		margin: 0 0 1rem;
	}
	.count,
	.summary {
		color: #435977;
	}
	.offline {
		padding: 0.75rem 1rem;
		border-inline-start: 4px solid #b35c00;
		background: #fff6ea;
	}
	.library-layout {
		display: grid;
		grid-template-columns: 14.5rem minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}
	.filter-panel {
		box-sizing: border-box;
		padding: 1.25rem;
		border: 1px solid #d6e0eb;
		border-radius: 1.1rem;
		background: white;
	}
	.filter-panel summary {
		display: none;
	}
	.filter-body {
		display: grid;
		gap: 0.75rem;
	}
	.filter-body h2 {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		color: #435977;
		font-size: 0.9rem;
		font-weight: 700;
	}
	input,
	select {
		width: 100%;
		min-height: 48px;
		box-sizing: border-box;
		font: inherit;
	}
	.clear,
	.more {
		min-height: 48px;
	}
	.clear {
		width: 100%;
		margin-top: 0.25rem;
		background: #eef3fa;
		color: #102952;
		border: 1px solid #d6e0eb;
	}
	.clear:disabled {
		opacity: 0.55;
		cursor: default;
	}
	.library-results {
		min-width: 0;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
		margin: 0;
		padding: 0;
	}
	.empty {
		grid-column: 1 / -1;
		display: grid;
		gap: 0.25rem;
		padding: 2rem;
		border: 1px solid #d6e0eb;
		border-radius: 1.1rem;
		background: white;
		list-style: none;
	}
	.empty span {
		color: #435977;
	}
	.more {
		margin-top: 1rem;
	}
	@media (max-width: 900px) {
		.library-layout {
			grid-template-columns: 12.5rem minmax(0, 1fr);
		}
		ul {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 700px) {
		.heading {
			align-items: start;
		}
		h1 {
			font-size: clamp(2.25rem, 12vw, 3.25rem);
		}
		.actions {
			width: 100%;
		}
		.actions .button {
			flex: 1 1 10rem;
		}
		.library-layout {
			grid-template-columns: minmax(0, 1fr);
		}
		.filter-panel {
			padding: 0.75rem 1rem;
		}
		.filter-panel summary {
			display: list-item;
			min-height: 48px;
			padding: 0.75rem 0;
			font-weight: 800;
			cursor: pointer;
		}
		.filter-panel:not([open]) .filter-body {
			display: none;
		}
		.filter-body {
			gap: 0.75rem;
			padding-bottom: 0.5rem;
		}
		ul {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
