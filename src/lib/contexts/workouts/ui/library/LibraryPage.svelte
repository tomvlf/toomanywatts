<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The library page: choose a sport, a length and an effort, and get one fitting workout.
-->
<script lang="ts">
	import { libraryName } from '$lib/shared-kernel/library-name';
	import { phrase } from '$lib/ui/phrases';
	import { hours } from '$lib/shared-kernel/format';
	import './library.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { application, selectedSport, showUsedSports, shownSports } from '$lib/composition';
	import { sportName } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		lengthCounts,
		pickWorkouts,
		type LibraryDto,
		type LibraryPreset
	} from '../../application/dto';
	import { effortLabel } from '../emphasis';
	import { messages } from '../messages';
	import LibraryIcon, { sportIcon } from './LibraryIcon.svelte';
	import LibrarySearch from './LibrarySearch.svelte';
	import TimeAndEffort from './TimeAndEffort.svelte';
	import WorkoutRow from './WorkoutRow.svelte';
	import EffortShape from '$lib/ui/effort/EffortShape.svelte';
	import { blocksOf } from '../viz/outline';
	import YoursSheet from './YoursSheet.svelte';

	/** What the page is asked. */
	let { choice = $bindable() }: { choice: LibraryPreset } = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();

	/** The library as it was read; null while loading. */
	let result = $state.raw<Result<LibraryDto> | null>(null);
	/** Man or woman, as chosen on the Athlete page. */
	let who = $state<'man' | 'woman'>('man');
	/** The workouts that were saved for later. */
	let savedIds = $state.raw<readonly string[]>([]);
	/** How often the athlete asked for another one. */
	let turn = $state(0);
	/** What a screen reader says after a change. */
	let said = $state('');
	/** The sheets stay mounted once the library has loaded and are opened imperatively,
	 *  so a fast close-then-reopen cannot be lost to the native dialog's async close event. */
	let searchSheet: LibrarySearch | undefined = $state();
	/** The panel with the athlete's own workouts. */
	let yoursSheet: YoursSheet | undefined = $state();

	/** The library; null while loading or when reading failed. */
	const library = $derived(result?.ok ? result.value : null);
	/** Whether the library could be read. */
	const readable = $derived(!result || (result.ok && result.value.library.available));
	/** The workouts of the chosen sport. */
	const items = $derived(library?.workouts.filter((item) => item.sport === choice.sport) ?? []);
	/** How many workouts there are of each length. */
	const counts = $derived(library ? lengthCounts(items, choice.feel) : []);
	/** The workouts that fit, best first. */
	const picks = $derived(library ? pickWorkouts(items, choice.feel, choice.minutes) : []);
	/** The one on screen. */
	const current = $derived(picks[turn % picks.length] ?? null);
	/** The other picks, starting after the current one. */
	const others = $derived(picks.map((_, i) => picks[(turn + i + 1) % picks.length]!).slice(0, -1));

	// Another question starts at its first answer.
	$effect(() => {
		void [choice.sport, choice.feel, choice.minutes];
		turn = 0;
		said = '';
	});

	/** Read the library and the saved workouts. */
	async function load() {
		result = null;
		const app = await application();
		const [saved, read] = await Promise.all([app.readSavedWorkouts(), app.readLibrary()]);
		if (saved.ok) savedIds = saved.value;
		const body = app.bodyChoice.read();
		if (body.ok && body.value) who = body.value;
		result = read;
	}
	onMount(() => {
		void load();
		void showUsedSports();
	});

	/** Show the next fitting workout and say its name. */
	function another() {
		turn++;
		const next = picks[turn % picks.length];
		if (next)
			said = `${libraryName(next.id, next.name)}, ${effortLabel(next)}, ${hours(next.minutes)}`;
	}

	/** Open the ride screen with this workout. */
	async function start() {
		if (!current) return;
		if (current.sport === 'swim') await goto(resolve('/pool/[id]', { id: current.id }));
		else await goto(resolve('/player'), { state: { workoutId: current.id } });
	}
</script>

{#snippet tools()}
	<h1>{m.library_title}</h1>
	<div class="tools">
		<div class="sport" role="group" aria-label={m.sport}>
			{#each shownSports.list as sport (sport.id)}
				{const icon = $derived(sportIcon(sport.id))}
				<button
					type="button"
					aria-pressed={choice.sport === sport.id}
					aria-label={sportName(sport.id, sport.label)}
					onclick={() => {
						selectedSport.id = sport.id;
						choice = { ...choice, sport: sport.id };
					}}
				>
					{#if icon}<LibraryIcon name={icon} />{:else}{sportName(sport.id, sport.label).slice(
							0,
							2
						)}{/if}
				</button>
			{/each}
		</div>
		<div class="rounds">
			<button
				type="button"
				class="round"
				aria-label={m.search}
				disabled={!library}
				onclick={() => void searchSheet?.open()}
			>
				<LibraryIcon name="search" />
			</button>
			<button
				type="button"
				class="round"
				aria-label={m.yours}
				disabled={!library}
				onclick={() => void yoursSheet?.open()}
			>
				<LibraryIcon name="mark" />
			</button>
			<a class="round create" href={resolve('/editor')} aria-label={m.create_workout}>
				<LibraryIcon name="plus" />
			</a>
		</div>
	</div>
{/snippet}

<div class="lib library">
	{#if readable}
		<div class="page">
			<TimeAndEffort
				bind:feel={choice.feel}
				bind:minutes={choice.minutes}
				{counts}
				top={tools}
				sport={choice.sport}
				{who}
			/>
			<section class="answer" aria-label={m.workouts} aria-busy={!result}>
				{#if !result}
					<div class="waiting"></div>
				{:else if !current}
					<p>{m.no_workouts}</p>
				{:else}
					<a
						class="hero"
						href={resolve('/workout/[id]', { id: current.id })}
						aria-label="{libraryName(current.id, current.name)}, {effortLabel(current)}, {hours(
							current.minutes
						)}, {current.load ?? '--'} {m.load.toLowerCase()}"
					>
						<span class="shape">
							<EffortShape blocks={blocksOf(current)} width={600} height={120} gap={2} />
						</span>
						<b>{libraryName(current.id, current.name)}</b>
						<em>{hours(current.minutes)}</em>
						<small>{effortLabel(current)}</small>
						<small>{current.load ?? '--'} {m.load.toLowerCase()}</small>
					</a>
					<div class="act">
						<button type="button" class="go" onclick={start}>
							{#if current.sport === 'swim'}{m.at_pool}{:else}
								<LibraryIcon name="play" size={18} />{m.start}
							{/if}
						</button>
						{#if picks.length > 1}
							<button type="button" class="go quiet" onclick={another}>
								<LibraryIcon name="mix" size={20} />{m.another}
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
				<p class="note" role="alert">{phrase(result.error)}</p>
			{:else}
				<p class="note" role="status">{m.library_not_on_device}</p>
			{/if}
			<button type="button" class="go" onclick={load}>{m.try_again}</button>
			{#if library?.local.length}
				<section aria-label={m.workouts}>
					<h2>{m.on_this_device}</h2>
					<ul class="rows">
						{#each library.local as item (item.id)}<WorkoutRow {item} />{/each}
					</ul>
				</section>
			{/if}
		</div>
	{/if}

	{#if library}
		<LibrarySearch
			bind:this={searchSheet}
			items={[...library.workouts, ...library.local]}
			copies={library.copies}
			sport={choice.sport}
		/>
		<YoursSheet
			bind:this={yoursSheet}
			local={library.local}
			allWorkouts={library.workouts}
			{savedIds}
			copies={library.copies}
			sport={choice.sport}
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
		flex: none;
		font-size: 1.75rem;
		font-weight: 700;
	}
	/* Beside a long title, or with a third sport, the sports go to a line of their own. */
	.tools {
		display: flex;
		flex: 1;
		flex-wrap: wrap-reverse;
		gap: 0.4rem;
		justify-content: flex-end;
	}
	.rounds {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		justify-content: flex-end;
	}
	.sport {
		display: flex;
		/* Its line is under the title, so it may grow past the tools' share of the width. */
		flex: none;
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
			grid-template-columns: minmax(26rem, 5fr) 7fr;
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
