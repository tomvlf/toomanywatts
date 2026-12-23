<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { RoadCard } from '../../application/queries/coach-road';
	import CoachIcon from './CoachIcon.svelte';

	/**
	 * Today's card: title, number, line, note, main button.
	 * The note is passed in from the route (it depends on warnings and check-in).
	 */
	let {
		card,
		note = null,
		onStart,
		onSeeRide,
		onOpenWorkout,
		onNewGoal
	}: {
		card: RoadCard;
		note?: { tone: 'warn' | 'muted' | 'ok'; text: string } | null;
		onStart?: () => void;
		onSeeRide?: () => void;
		onOpenWorkout?: () => void;
		onNewGoal?: () => void;
	} = $props();

	const buttonLabel = $derived(
		card.button === 'start'
			? 'Start'
			: card.button === 'ride'
				? 'See the ride'
				: card.button === 'open'
					? 'Open the workout'
					: card.button === 'new-goal'
						? 'New goal'
						: null
	);
</script>

<section class="card" aria-label="Today">
	<div class="name">
		<h2>{card.title}</h2>
		{#if card.big}<b class="num">{card.big}</b>{/if}
	</div>
	<p class="muted">{card.sub}</p>
	{#if note}
		{#if note.tone === 'warn'}
			<p class="warn">
				<CoachIcon name="warn" size={22} />
				<span>{note.text}</span>
			</p>
		{:else}
			<p class="muted-line">{note.text}</p>
		{/if}
	{/if}
	{#if buttonLabel}
		{#if card.button === 'start'}
			<button class="go" onclick={onStart}>
				<CoachIcon name="play" size={18} />
				{buttonLabel}
			</button>
		{:else if card.button === 'ride'}
			<a class="go quiet" href={resolve('/activity/[id]', { id: '' })} onclick={onSeeRide}>
				{buttonLabel}
			</a>
		{:else if card.button === 'open'}
			<a class="go quiet" href={card.href ?? '#'} onclick={onOpenWorkout}>
				{buttonLabel}
			</a>
		{:else if card.button === 'new-goal'}
			<button class="go quiet" onclick={onNewGoal}>{buttonLabel}</button>
		{/if}
	{/if}
</section>

<style>
	.card {
		display: grid;
		gap: 0.7rem;
		padding: 1.1rem 1.1rem 0.25rem;
		border-radius: 26px;
		background: var(--color-surface);
		box-shadow: 0 10px 30px var(--color-lift, rgb(0 0 0 / 0.3));
		position: relative;
	}
	.name {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
	.name h2,
	.name b {
		font-size: 1.625rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		margin: 0;
	}
	.muted {
		color: var(--color-muted);
		margin: 0;
	}
	.muted-line {
		color: var(--color-muted);
		margin: 0;
	}
	.warn {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
		padding: 0.75rem 0.9rem;
		border-radius: 14px;
		background: var(--color-warn-tint);
		color: var(--color-warn-text);
		font-weight: 550;
		margin: 0;
	}
	.warn :global(svg) {
		margin-top: 1px;
	}
	.go {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		width: 100%;
		min-height: 54px;
		padding: 0 1.25rem;
		border-radius: 16px;
		background: var(--action);
		color: var(--color-on-action);
		font-size: 1.125rem;
		font-weight: 700;
		border: 0;
		cursor: pointer;
		text-decoration: none;
	}
	.go.quiet {
		background: none;
		box-shadow: inset 0 0 0 2px var(--action);
		color: var(--color-text);
	}
</style>
