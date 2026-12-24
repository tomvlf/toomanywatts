<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import {
		FEELS,
		pickWorkouts,
		lengthCounts,
		sliderMinutes,
		type Feel,
		type LibraryDto,
		type LibraryWorkoutDto
	} from '$lib/contexts/workouts/application/dto';
	import {
		back,
		land,
		place,
		profile,
		small,
		stand,
		type SceneBox,
		type PlacedScene
	} from './scenes';
	import LibrarySearch from './LibrarySearch.svelte';
	import YoursSheet from './YoursSheet.svelte';

	/** What another page asked to open on, read once: later choices are the rider's own. */
	const preset = page.state.library;
	let sport = $state<SportId>(preset?.sport ?? 'ride');
	let feel = $state<Feel>(preset?.feel ?? 'medium');
	let minutes = $state(preset ? sliderMinutes(preset.minutes) : 60);
	let result = $state<Result<LibraryDto> | null>(null);
	let picks = $state<readonly LibraryWorkoutDto[]>([]);
	let pickIndex = $state(0);
	let loading = $state(true);
	let showSearch = $state(false);
	let showYours = $state(false);
	let savedIds = $state<string[]>([]);

	// Landscape drawing state
	let box = $state<SceneBox | null>(null);
	let placed = $state<PlacedScene | null>(null);
	let heights = $state<number[]>([]);
	let askEl: HTMLElement;
	let riderEl: HTMLElement;

	const current = $derived(picks[pickIndex] ?? null);
	const sportItems = $derived(
		result?.ok ? result.value.workouts.filter((w) => w.sport === sport) : []
	);
	const counts = $derived(result?.ok ? lengthCounts(sportItems, feel) : []);
	const maxCount = $derived(counts.length ? Math.max(...counts) : 1);
	const riderShare = $derived((minutes - 20) / 160);

	async function load() {
		loading = true;
		const app = await application();
		result = await app.readLibrary();
		const saved = await app.readSavedWorkouts();
		if (saved.ok) savedIds = saved.value;
		loading = false;
		updatePicks();
	}

	function updatePicks() {
		if (!result?.ok) {
			picks = [];
			return;
		}
		picks = pickWorkouts(sportItems, feel, minutes);
		pickIndex = 0;
	}

	function measure() {
		if (!askEl) return;
		const rect = askEl.getBoundingClientRect();
		const w = rect.width;
		const h = rect.height;
		const pad = 42;
		const foot = h - 140;
		const low = foot - 14;
		const number = 80;
		const rise = Math.min(foot - 22 - number, w * 0.42);
		box = {
			w,
			h,
			u: Math.min(1.7, Math.max(0.8, rise / 105)),
			far: number + (foot - number) * 0.3,
			pad,
			low,
			rise,
			foot
		};
		heights = profile(feel);
		placed = box ? place(heights, box) : null;
		updateRider();
	}

	function updateRider() {
		if (!placed || !riderEl) return;
		const x = placed.x(riderShare);
		const y = placed.y(riderShare);
		const lean = Math.atan2(
			placed.y(riderShare + 0.02) - placed.y(riderShare - 0.02),
			placed.x(riderShare + 0.02) - placed.x(riderShare - 0.02)
		);
		const up = 20;
		riderEl.style.transform = `translate(${x + Math.sin(lean) * up}px, ${y - Math.cos(lean) * up}px) rotate(${Math.max(-0.45, Math.min(0.35, lean))}rad)`;
	}

	function onTimeInput(event: Event) {
		const input = event.target as HTMLInputElement;
		minutes = Number(input.value);
		updatePicks();
		updateRider();
	}

	function onFeelChange(id: Feel) {
		feel = id;
		heights = profile(feel);
		if (box) placed = place(heights, box);
		updatePicks();
		updateRider();
	}

	function onSportChange(id: SportId) {
		sport = id;
		updatePicks();
	}

	function another() {
		if (picks.length < 2) return;
		pickIndex = (pickIndex + 1) % picks.length;
	}

	async function startWorkout() {
		if (!current) return;
		await goto(resolve('/player'), { state: { workoutId: current.id } });
	}

	function formatTime(min: number): string {
		if (min >= 180) return '3 h +';
		if (min < 60) return `${min} min`;
		return `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;
	}

	$effect(() => {
		load();
	});

	// Measure writes box, heights and placed and reads them back, so untrack keeps
	// feel as the only dependency; reading them here would loop (RoadScene.svelte).
	$effect(() => {
		void feel;
		untrack(measure);
	});

	$effect(() => {
		if (typeof ResizeObserver !== 'undefined' && askEl) {
			const observer = new ResizeObserver(() => measure());
			observer.observe(askEl);
			return () => observer.disconnect();
		}
	});
</script>

<svelte:head>
	<title>Library</title>
</svelte:head>

<main class="library">
	<section class="ask" bind:this={askEl} aria-label="Time and effort">
		{#if box && placed}
			<svg class="scene" viewBox="0 0 {box.w} {box.h}" aria-hidden="true" preserveAspectRatio="none">
				<Shapes shapes={back(feel, box)} />
				<Shapes shapes={stand(feel, box, placed)} />
				<Shapes shapes={land(feel, box, placed)} />
			</svg>
		{/if}

		<header class="top">
			<h1 class="visually-hidden">Library</h1>
			<div class="tools">
				<div class="sport-switch" role="group" aria-label="Sport">
					{#each Object.values(SPORTS) as s (s.id)}
						<button
							type="button"
							aria-pressed={sport === s.id}
							aria-label={s.label}
							onclick={() => onSportChange(s.id)}
						>
							{s.label}
						</button>
					{/each}
				</div>
				<button type="button" class="round" aria-label="Search" onclick={() => (showSearch = true)}>
					Search
				</button>
				<button type="button" class="round" aria-label="Yours" onclick={() => (showYours = true)}>
					Yours
				</button>
			</div>
		</header>

		<label class="big" for="time" id="big">
			{formatTime(minutes)}
		</label>

		<div class="climb"></div>

		{#if counts.length}
			<div class="bars" aria-hidden="true">
				{#each counts as count, i (i)}
					{@const h = count ? 4 + 56 * Math.sqrt(count / maxCount) : 0}
					{@const solid = Math.abs(i - (minutes - 20) / 5) <= 1}
					<div
						class="bar"
						style="height: {h}px; opacity: {solid ? 1 : 0.28}"
					></div>
				{/each}
			</div>
		{/if}

		<input
			id="time"
			type="range"
			min="20"
			max="180"
			step="5"
			value={minutes}
			aria-label="How long"
			aria-valuetext={minutes >= 180 ? '3 h or more' : `${minutes} minutes`}
			oninput={onTimeInput}
		/>

		<span class="rider" bind:this={riderEl} aria-hidden="true">
			<span class="arrow">‹</span>
			<span class="sport-icon">{sport === 'ride' ? '🚴' : '🏃'}</span>
			<span class="arrow">›</span>
		</span>

		<div class="feel" role="group" aria-label="How hard">
			{#each FEELS as f (f.id)}
				<button
					type="button"
					data-feel={f.id}
					aria-pressed={feel === f.id}
					onclick={() => onFeelChange(f.id)}
				>
					<svg viewBox="0 0 96 92" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
						<Shapes shapes={small(f.id, 96, 92)} />
					</svg>
					<span>{f.label}</span>
				</button>
			{/each}
		</div>
	</section>

	<section class="answer" aria-label="Workouts">
		{#if loading}
			<div class="hero-loading"></div>
		{:else if !result?.ok}
			<p role="alert">The library is not on this device yet.</p>
			<button type="button" onclick={load}>Try again</button>
		{:else if !result.value.library.available}
			<p role="status">The library is not on this device yet.</p>
			<button type="button" onclick={load}>Try again</button>
			{#if result.value.local.length}
				<h3>Your workouts</h3>
				<ul class="rows">
					{#each result.value.local as item (item.id)}
						<li>
							<a href={resolve('/workout/[id]', { id: item.id })}>{item.name}</a>
						</li>
					{/each}
				</ul>
			{/if}
		{:else if !current}
			<p>No workouts here yet.</p>
		{:else}
			<div class="hero">
				<h2>{current.name}</h2>
				<p class="meta">
					{current.minutes} min · {current.emphasis ?? (current.source === 'basic' ? 'Basic' : 'Your workout')}
					{#if current.load !== null}· {current.load} load{/if}
				</p>
				<div class="act">
					<button type="button" class="go" onclick={startWorkout}>Start</button>
					{#if picks.length > 1}
						<button type="button" class="go quiet" onclick={another}>Another</button>
					{/if}
				</div>
			</div>

			{#if picks.length > 1}
				<ul class="rows">
					{#each picks.filter((_, i) => i !== pickIndex) as item (item.id)}
						<li>
							<a href={resolve('/workout/[id]', { id: item.id })}>
								{item.name} · {item.minutes} min
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</section>
</main>

{#if showSearch && result?.ok}
	<LibrarySearch
		items={[...result.value.workouts, ...result.value.local]}
		{sport}
		onclose={() => (showSearch = false)}
	/>
{/if}

{#if showYours && result?.ok}
	<YoursSheet
		local={result.value.local}
		allWorkouts={result.value.workouts}
		{savedIds}
		copies={result.value.copies}
		{sport}
		onclose={() => (showYours = false)}
	/>
{/if}

<style>
	.library {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
	}
	.ask {
		position: relative;
		display: flex;
		flex-direction: column;
		padding: 0.75rem 1rem 2.5rem;
		overflow: hidden;
		background: var(--poster-century-ground-3);
		color: var(--poster-century-ink);
		min-height: 60dvh;
	}
	.scene {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.top {
		position: relative;
		display: flex;
		justify-content: space-between;
		align-items: center;
		z-index: 1;
	}
	.top h1 {
		margin: 0;
		font-size: 1.5rem;
		color: var(--poster-paper);
	}
	.tools {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.sport-switch {
		display: flex;
		gap: 0.25rem;
	}
	.sport-switch button {
		padding: 0.4rem 0.8rem;
		border: none;
		border-radius: 999px;
		background: color-mix(in srgb, var(--poster-paper) 20%, transparent);
		color: var(--poster-paper);
		font-size: 0.85rem;
		cursor: pointer;
		min-height: 44px;
	}
	.sport-switch button[aria-pressed='true'] {
		background: var(--poster-paper);
		color: var(--poster-century-ink);
	}
	.round {
		padding: 0.4rem 0.8rem;
		border: none;
		border-radius: 999px;
		background: color-mix(in srgb, var(--poster-paper) 20%, transparent);
		color: var(--poster-paper);
		font-size: 0.85rem;
		cursor: pointer;
		min-height: 44px;
	}
	.big {
		position: relative;
		display: block;
		margin-top: 0.35rem;
		font-size: clamp(4.25rem, 21vw, 6rem);
		font-weight: 700;
		line-height: 0.95;
		letter-spacing: -0.05em;
		font-variant-numeric: tabular-nums;
		color: var(--poster-paper);
		z-index: 1;
		pointer-events: none;
	}
	.climb {
		flex: 1 0 150px;
	}
	.bars {
		position: relative;
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: 44px;
		margin: 0.75rem 0;
		z-index: 1;
	}
	.bar {
		flex: 1;
		background: var(--poster-paper);
		border-radius: 2px 2px 0 0;
		min-height: 0;
	}
	input[type='range'] {
		position: absolute;
		inset: 64px 0 auto;
		width: 100%;
		height: 200px;
		margin: 0;
		opacity: 0;
		cursor: pointer;
		z-index: 2;
	}
	.rider {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		width: 72px;
		height: 44px;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--color-library-ink);
		box-shadow: 0 0 0 4px var(--poster-century-ground-3);
		pointer-events: none;
		z-index: 3;
		will-change: transform;
		font-size: 1.2rem;
	}
	.rider .arrow {
		font-size: 0.8rem;
		opacity: 0.6;
	}
	.feel {
		position: relative;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
		margin-top: auto;
		z-index: 1;
	}
	.feel button {
		position: relative;
		display: grid;
		align-items: end;
		justify-items: center;
		height: 80px;
		padding: 0 0 5px;
		border: none;
		border-radius: 16px;
		overflow: hidden;
		background: var(--poster-century-ground-3);
		color: var(--poster-paper);
		font-weight: 650;
		cursor: pointer;
		min-height: 44px;
	}
	.feel button svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.feel button span {
		position: relative;
		font-size: 0.8rem;
	}
	.feel button[aria-pressed='true'] {
		box-shadow:
			0 0 0 3px var(--poster-century-ground-3),
			0 0 0 6px var(--poster-paper);
	}
	.answer {
		position: relative;
		margin-top: -1.6rem;
		padding: 1.25rem 1rem 1.5rem;
		border-radius: 26px 26px 0 0;
		background: var(--color-surface);
		z-index: 1;
	}
	.hero h2 {
		margin: 0;
		font-size: 1.6rem;
	}
	.hero .meta {
		margin: 0.25rem 0;
		color: var(--color-muted);
	}
	.act {
		display: flex;
		gap: 0.5rem;
		margin: 0.9rem 0;
	}
	.act .go {
		padding: 0.75rem 1.5rem;
		border: none;
		border-radius: 999px;
		background: var(--color-library-ink);
		color: var(--color-library-on-ink);
		font-weight: 650;
		cursor: pointer;
		min-height: 44px;
	}
	.act .go.quiet {
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows li {
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--color-border-soft);
	}
	.rows a {
		color: var(--color-text);
		text-decoration: none;
	}
	.hero-loading {
		height: 120px;
	}
</style>
