<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts" module>
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Feel } from '../../application/dto';

	/** What the page is asked; Back restores it, nothing is stored longer. */
	export type LibraryChoice = { sport: SportId; feel: Feel; minutes: number };
</script>

<script lang="ts">
	import '@fontsource-variable/rethink-sans';
	import './library.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { application } from '$lib/composition';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import { lengthCounts, pickWorkouts, type LibraryDto } from '../../application/dto';
	import { effortLabel } from '../emphasis';
	import { hoursMinutes } from './length';
	import LibraryIcon, { sportIcon } from './LibraryIcon.svelte';
	import LibrarySearch from './LibrarySearch.svelte';
	import TimeAndEffort from './TimeAndEffort.svelte';
	import WorkoutRow from './WorkoutRow.svelte';
	import WorkoutShape from './WorkoutShape.svelte';
	import YoursSheet from './YoursSheet.svelte';

	let { choice = $bindable() }: { choice: LibraryChoice } = $props();

	let result = $state.raw<Result<LibraryDto> | null>(null);
	let savedIds = $state.raw<readonly string[]>([]);
	let turn = $state(0);
	let said = $state('');
	let showSearch = $state(false);
	let showYours = $state(false);

	const library = $derived(result?.ok ? result.value : null);
	const readable = $derived(!result || (result.ok && result.value.library.available));
	const items = $derived(library?.workouts.filter((item) => item.sport === choice.sport) ?? []);
	const counts = $derived(library ? lengthCounts(items, choice.feel) : []);
	const picks = $derived(library ? pickWorkouts(items, choice.feel, choice.minutes) : []);
	const current = $derived(picks[turn % picks.length] ?? null);
	/** The other picks, starting after the current one. */
	const others = $derived(picks.map((_, i) => picks[(turn + i + 1) % picks.length]!).slice(0, -1));

	// Another question starts at its first answer.
	$effect(() => {
		void [choice.sport, choice.feel, choice.minutes];
		turn = 0;
		said = '';
	});

	async function load() {
		result = null;
		const app = await application();
		const saved = await app.readSavedWorkouts();
		if (saved.ok) savedIds = saved.value;
		result = await app.readLibrary();
	}
	onMount(() => void load());

	function another() {
		turn++;
		const next = picks[turn % picks.length];
		if (next) said = `${next.name}, ${effortLabel(next)}, ${hoursMinutes(next.minutes)}`;
	}

	async function start() {
		if (current) await goto(resolve('/player'), { state: { workoutId: current.id } });
	}
</script>

<svelte:head>
	<title>Library</title>
</svelte:head>

{#snippet tools()}
	<h1>Library</h1>
	<div class="tools">
		<div class="sport" role="group" aria-label="Sport">
			{#each Object.values(SPORTS) as sport (sport.id)}
				{@const icon = sportIcon(sport.id)}
				<button
					type="button"
					aria-pressed={choice.sport === sport.id}
					aria-label={sport.label}
					onclick={() => (choice.sport = sport.id)}
				>
					{#if icon}<LibraryIcon name={icon} />{:else}{sport.label.slice(0, 2)}{/if}
				</button>
			{/each}
		</div>
		<button
			type="button"
			class="round"
			aria-label="Search"
			disabled={!library}
			onclick={() => (showSearch = true)}
		>
			<LibraryIcon name="search" />
		</button>
		<button
			type="button"
			class="round"
			aria-label="Yours"
			disabled={!library}
			onclick={() => (showYours = true)}
		>
			<LibraryIcon name="mark" />
		</button>
		<a class="round create" href={resolve('/editor')} aria-label="Create workout">
			<LibraryIcon name="plus" />
		</a>
	</div>
{/snippet}

<div class="lib library">
	{#if readable}
		<div class="page">
			<TimeAndEffort
				sport={choice.sport}
				bind:feel={choice.feel}
				bind:minutes={choice.minutes}
				{counts}
				top={tools}
			/>
			<section class="answer" aria-label="Workouts" aria-busy={!result}>
				{#if !result}
					<div class="waiting"></div>
				{:else if !current}
					<p>No workouts here yet.</p>
				{:else}
					<a
						class="hero"
						href={resolve('/workout/[id]', { id: current.id })}
						aria-label="{current.name}, {effortLabel(current)}, {hoursMinutes(
							current.minutes
						)}, {current.load ?? '--'} load"
					>
						<span class="shape">
							<WorkoutShape item={current} width={600} height={120} gap={2} />
						</span>
						<b>{current.name}</b>
						<em>{hoursMinutes(current.minutes)}</em>
						<small>{effortLabel(current)}</small>
						<small>{current.load ?? '--'} load</small>
					</a>
					<div class="act">
						<button type="button" class="go" onclick={start}>
							<LibraryIcon name="play" size={18} />Start
						</button>
						{#if picks.length > 1}
							<button type="button" class="go quiet" onclick={another}>
								<LibraryIcon name="mix" size={20} />Another
							</button>
						{/if}
					</div>
					<p class="visually-hidden" role="status">{said}</p>
					<ul class="rows more">
						{#each others as item (item.id)}<WorkoutRow {item} />{/each}
					</ul>
				{/if}
			</section>
		</div>
	{:else}
		<div class="missing">
			<header class="top">{@render tools()}</header>
			{#if result && !result.ok}
				<p class="note" role="alert">{result.error}</p>
			{:else}
				<p class="note" role="status">The library is not on this device yet.</p>
			{/if}
			<button type="button" class="go" onclick={load}>Try again</button>
			{#if library?.local.length}
				<section aria-label="Workouts">
					<h2>On this device</h2>
					<ul class="rows">
						{#each library.local as item (item.id)}<WorkoutRow {item} />{/each}
					</ul>
				</section>
			{/if}
		</div>
	{/if}

	{#if showSearch && library}
		<LibrarySearch
			items={[...library.workouts, ...library.local]}
			copies={library.copies}
			sport={choice.sport}
			onclose={() => (showSearch = false)}
		/>
	{/if}
	{#if showYours && library}
		<YoursSheet
			local={library.local}
			allWorkouts={library.workouts}
			{savedIds}
			copies={library.copies}
			sport={choice.sport}
			onclose={() => (showYours = false)}
		/>
	{/if}
</div>

<style>
	/* The numbers are the prototype's: docs/prototypes/library/1-time-and-legs.html. */
	.library {
		display: flex;
		flex-direction: column;
		background: var(--surface);
	}
	h1 {
		font-size: 1.75rem;
		font-weight: 700;
	}
	.tools {
		display: flex;
		flex: none;
		gap: 0.4rem;
		margin-left: auto;
	}
	.sport {
		display: flex;
		border-radius: 99px;
	}
	.sport [aria-pressed='true'] {
		background: var(--accent);
		color: var(--on-accent);
	}
	/* The narrowest phones have no room for it beside the title; Yours has it too. */
	@media (max-width: 379px) {
		.tools .create {
			display: none;
		}
	}
	.answer {
		position: relative;
		margin-top: -1.6rem;
		padding: 1.25rem var(--pad) 1.5rem;
		border-radius: 26px 26px 0 0;
		background: var(--surface);
	}
	.waiting {
		min-height: 60dvh;
	}
	.hero {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.1rem 1rem;
		width: 100%;
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}
	.hero:hover {
		text-decoration: none;
	}
	.hero .shape {
		grid-column: 1 / -1;
		height: 84px;
		margin-bottom: 0.6rem;
	}
	.hero b,
	.hero em {
		font-size: 1.6rem;
		font-weight: 700;
		line-height: 1.15;
	}
	.hero b {
		letter-spacing: -0.02em;
	}
	.hero small {
		color: var(--muted);
		font-size: 1rem;
	}
	.act {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		margin: 0.9rem 0 1.25rem;
	}
	.missing {
		padding: 1rem var(--pad);
	}
	.missing .top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		min-height: 48px;
	}
	.missing .note {
		margin: 1rem 0 1.5rem;
		font-size: 1.125rem;
	}
	.missing h2 {
		margin: 1.5rem 0 0.5rem;
		font-size: 1.0625rem;
	}
	@media (max-height: 700px) {
		.hero .shape {
			height: 56px;
		}
	}
	@media (min-width: 1000px) {
		.page {
			flex: 1;
			display: grid;
			grid-template-columns: minmax(24rem, 5fr) 7fr;
		}
		.answer {
			margin: 0;
			padding: 2rem;
			border-radius: 0;
		}
		.hero .shape {
			height: 26dvh;
		}
		.hero b,
		.hero em {
			font-size: 2.5rem;
		}
		.act {
			max-width: 28rem;
		}
		.more {
			grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
			column-gap: 2rem;
		}
	}
</style>
