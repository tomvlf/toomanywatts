<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { Difficulty, WorkoutCatalogDto } from '../application/dto';

	// Render a page at a time: hundreds of rows at once is slow on low-power phones.
	const PAGE = 30;
	let sport = $state<SportId>('ride');
	let difficulty = $state<Difficulty | ''>('');
	let maxDuration = $state('');
	let shown = $state(PAGE);
	let result = $state<{ ok: true; value: WorkoutCatalogDto } | { ok: false; error: string } | null>(
		null
	);

	const labels: Record<Difficulty, string> = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' };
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

	const library = $derived(
		result?.ok ? result.value.items.filter((item) => item.source === 'library') : []
	);
</script>

<section aria-labelledby="catalog-heading">
	<h2 id="catalog-heading">Calibrated workouts</h2>
	<p class="intro">
		Training stress is calculated at your threshold, so the same workout scores the same for
		everyone. The coach picks from this list.
	</p>
	<form class="filters" onsubmit={(event) => event.preventDefault()}>
		<label>
			Sport
			<select bind:value={sport}>
				{#each Object.values(SPORTS) as option (option.id)}
					<option value={option.id}>{option.label}</option>
				{/each}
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
				Calibrated workouts aren't on this device yet. Connect to the internet once to load them.
			</p>
		{/if}
		<p class="count" aria-live="polite">
			{library.length}
			{library.length === 1 ? 'workout matches' : 'workouts match'}
		</p>
		<ul>
			{#each library.slice(0, shown) as item (item.id)}
				<li>
					<a href={resolve('/workout/[id]', { id: item.id })}>
						<span class="name">
							{item.title}
							<small>
								{item.emphasis ? emphasisLabels[item.emphasis] : 'Unclassified'},
								{Math.round(item.minutes)} min
							</small>
						</span>
						<span class="badges">
							<span class="difficulty" data-difficulty={item.difficulty ?? 'unknown'}>
								{item.difficulty ? labels[item.difficulty] : '--'}
							</span>
							<span class="tss">
								<strong>{item.estimatedTss === null ? '--' : Math.round(item.estimatedTss)}</strong>
								TSS
							</span>
						</span>
					</a>
				</li>
			{:else}
				<li class="empty">No workouts match. Try a longer duration or any difficulty.</li>
			{/each}
		</ul>
		{#if library.length > shown}
			<button type="button" onclick={() => (shown += PAGE)}>Show more workouts</button>
		{/if}
	{/if}
</section>

<style>
	section {
		margin-top: 2.5rem;
	}
	.intro,
	.count,
	small {
		color: var(--color-muted);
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
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 1rem;
		align-items: center;
		padding: 0.9rem 0.25rem;
		border-bottom: 1px solid var(--color-border-soft);
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	a:hover .name {
		text-decoration: underline;
	}
	small {
		display: block;
		font-weight: 450;
	}
	.badges {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		font-variant-numeric: tabular-nums;
	}
	/* Fill level encodes difficulty in shape as well as colour; the word is always shown. */
	.difficulty {
		min-width: 5.5rem;
		padding: 0.2rem 0.5rem;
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
		min-width: 4.5rem;
		text-align: end;
		color: var(--color-muted);
	}
	.tss strong {
		color: var(--color-text-strong);
		font-size: 1.15rem;
	}
	.offline {
		padding: 0.75rem 1rem;
		border-inline-start: 4px solid var(--color-warn);
		background: var(--color-warn-soft);
	}
	.empty {
		padding: 1rem 0;
	}
	button {
		margin-top: 1rem;
		min-height: 2.75rem;
	}
</style>
