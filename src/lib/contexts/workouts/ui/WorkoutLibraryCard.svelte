<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import type { WorkoutCatalogItemDto, WorkoutDto } from '../application/dto';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import type { Result } from '$lib/shared-kernel/types';
	import WorkoutTile from './WorkoutTile.svelte';

	/**
	 * One reference-style library card: category/title first, exact known summary values
	 * next, and a lazy block profile as the visual footer. The profile may be unavailable
	 * offline, in which case it shows an honest unavailable label instead of a fake chart.
	 */
	let {
		item,
		profile
	}: {
		item: WorkoutCatalogItemDto;
		profile: Promise<Result<WorkoutProfileDto>> | undefined;
	} = $props();

	const emphasisLabels: Record<Exclude<WorkoutCatalogItemDto['emphasis'], null>, string> = {
		recovery: 'Recovery',
		endurance: 'Endurance',
		tempo: 'Tempo',
		sweetspot: 'Sweet spot',
		threshold: 'Threshold',
		vo2: 'VO2 max',
		anaerobic: 'Anaerobic',
		test: 'Fitness test'
	};

	const difficultyLabels = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' } as const;

	/** Category text is the explicit emphasis or, for unclassified local rows, the difficulty. */
	const category = $derived(
		item.emphasis
			? emphasisLabels[item.emphasis]
			: item.difficulty
				? difficultyLabels[item.difficulty]
				: item.source === 'local'
					? 'Local workout'
					: 'Unclassified'
	);

	/** Workouts expose self-selected cadence metadata as a neutral presentation, never a reading. */
	const cadence = $derived(item.sport === 'ride' ? 'Self-selected' : 'Pace');

	/**
	 * Resolve the first user-facing target for local and opened library workouts.
	 * It adds compatibility detail to the card without exposing raw steps in the catalog query.
	 */
	const detail = $derived(
		item.source === 'local'
			? application().then(async (app) => {
					const result = await app.get(item.id);
					return result.ok ? { ok: true as const, value: result.value } : result;
				})
			: Promise.resolve({ ok: true as const, value: null as WorkoutDto | null })
	);
</script>

<li>
	<a class="card" href={resolve('/workout/[id]', { id: item.id })}>
		<div class="content">
			<p class="category">{category}</p>
			<h2>{item.title}</h2>
			<dl class="metrics">
				<div>
					<dt>Duration</dt>
					<dd>{item.minutes} min</dd>
				</div>
				<div>
					<dt>Intervals</dt>
					<dd>
						{#await profile}
							--
						{:then sampled}
							{#if sampled?.ok}
								{sampled.value.segments.filter((segment) => segment.phase === 'main').length ||
									sampled.value.segments.length ||
									'--'}
							{:else}
								--
							{/if}
						{:catch}
							--
						{/await}
					</dd>
				</div>
				<div>
					<dt>Cadence</dt>
					<dd>{cadence}</dd>
				</div>
				<div>
					<dt>Type</dt>
					<dd>{item.sport === 'ride' ? 'Ride workout' : 'Run workout'}</dd>
				</div>
			</dl>
			<p class="load">
				{#if item.difficulty}{difficultyLabels[item.difficulty]}{/if}
				{#if item.estimatedTss != null}
					{item.difficulty ? ' · ' : ''}{Math.round(item.estimatedTss)} TSS
				{:else if item.source === 'local'}
					{item.difficulty ? ' · ' : ''}Local
				{/if}
				{#await detail}
					<!-- detail loads with the local workout; no missing target is fabricated -->
				{:then opened}
					{#if opened?.ok && opened.value?.targets[0]}
						<span> · {opened.value.targets[0]}</span>
					{/if}
				{/await}
			</p>
		</div>
		<div class="profile">
			{#await profile}
				<p role="status">Loading profile...</p>
			{:then sampled}
				{#if sampled?.ok}
					<WorkoutTile
						profile={sampled.value}
						label="{item.title} workout blocks"
						width={600}
						height={58}
					/>
				{:else}
					<p role="img" aria-label="Profile unavailable">Profile not on this device yet</p>
				{/if}
			{:catch}
				<p role="img" aria-label="Profile unavailable">Profile not on this device yet</p>
			{/await}
		</div>
	</a>
</li>

<style>
	li {
		min-width: 0;
		list-style: none;
	}
	.card {
		position: relative;
		display: grid;
		grid-template-rows: minmax(11rem, auto) 4.75rem;
		min-width: 0;
		height: 100%;
		overflow: hidden;
		border: 1px solid #d6e0eb;
		border-radius: 1.1rem;
		background: white;
		color: inherit;
		text-decoration: none;
	}
	.card::before {
		content: '';
		position: absolute;
		top: 0;
		right: 1.1rem;
		width: 5.5rem;
		height: 0.38rem;
		border-radius: 0 0 0.45rem 0.45rem;
		background: #168976;
	}
	.card:hover {
		border-color: #154fbf;
		box-shadow: 0 12px 28px rgb(21 79 191 / 0.08);
	}
	.card:focus-visible {
		outline: 3px solid #154fbf;
		outline-offset: 3px;
	}
	.content {
		padding: 1.1rem 1.25rem 0.75rem;
	}
	h2,
	.category,
	.load {
		overflow-wrap: anywhere;
	}
	h2 {
		margin: 0.15rem 0 0;
		font-size: clamp(1.25rem, 3vw, 1.45rem);
		letter-spacing: -0.035em;
		line-height: 1.12;
	}
	.category,
	.load {
		color: #435977;
		font-size: 0.9rem;
	}
	.category {
		margin: 0;
		font-weight: 700;
	}
	.load {
		margin: 0.7rem 0 0;
		font-variant-numeric: tabular-nums;
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem 1rem;
		margin: 1rem 0 0;
	}
	.metrics div {
		min-width: 0;
	}
	dt {
		color: #435977;
		font-size: 0.78rem;
	}
	dd {
		margin: 0.15rem 0 0;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
	}
	.profile {
		display: grid;
		align-items: end;
		min-width: 0;
		height: 4.75rem;
		padding: 0.35rem 1.25rem 0;
		border-top: 1px solid #d6e0eb;
		background: #f8fafc;
	}
	.profile p {
		margin: 0 0 1.1rem;
		color: #435977;
		font-size: 0.82rem;
		text-align: center;
	}
	.profile :global(figure) {
		width: 100%;
	}
	.profile :global(svg) {
		height: 52px;
	}
	.profile :global(figcaption) {
		display: none;
	}
	@media (max-width: 480px) {
		.card {
			grid-template-rows: minmax(10.5rem, auto) 4.75rem;
		}
		.metrics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
