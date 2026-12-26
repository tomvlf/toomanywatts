<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadCard } from '../../application/queries/coach-road';
	import CoachIcon from './CoachIcon.svelte';

	/**
	 * Today's card: title, number, line, note, main button.
	 * The note is passed in from the route (it depends on warnings and check-in).
	 */
	let {
		card,
		note = null,
		week = null,
		onWeek,
		onStart,
		onSeeRide,
		onOpenWorkout,
		onNewGoal
	}: {
		/** What the card says. */
		card: RoadCard;
		/** A line from the coach, and how serious it is. */
		note?: { tone: 'warn' | 'muted' | 'ok'; text: string } | null;
		/** The week under the bike in words; only a narrow page shows it, the panel has it on wide. */
		week?: string | null;
		/** Called to open the week. */
		onWeek?: () => void;
		/** Called to start the session. */
		onStart?: () => void;
		/** Called to open the ride. */
		onSeeRide?: () => void;
		/** Called to open the workout. */
		onOpenWorkout?: () => void;
		/** Called to choose a new goal. */
		onNewGoal?: () => void;
	} = $props();

	/** The words on the main button; null without a button. */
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

	/** Swiped up further than this, the card opens the week. */
	const LIFT_PX = 40;
	/** Where the finger came down; null when there is no swipe. */
	let lift: { x: number; y: number; top: number } | null = null;
	/** How far the card is from the top of the screen, in pixels. */
	const topOf = (event: TouchEvent) => (event.currentTarget as Element).getBoundingClientRect().top;
</script>

<!-- The last button does what the swipe does. -->
<section
	class="card"
	aria-label="Today"
	ontouchstart={(event) => {
		const [{ clientX: x, clientY: y }] = event.touches;
		lift = event.touches.length === 1 ? { x, y, top: topOf(event) } : null;
	}}
	ontouchcancel={() => (lift = null)}
	ontouchend={(event) => {
		const { clientX, clientY } = event.changedTouches[0];
		const up = lift ? lift.y - clientY : 0;
		// Sideways, or a page that scrolled along on a short screen, is no swipe up.
		const straight = lift && up > Math.abs(lift.x - clientX) && topOf(event) === lift.top;
		lift = null;
		if (week && straight && up > LIFT_PX) onWeek?.();
	}}
>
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
			<button class="start" onclick={onStart}>
				<CoachIcon name="play" size={18} />
				{buttonLabel}
			</button>
		{:else if card.button === 'ride'}
			<button class="go quiet" onclick={onSeeRide}>
				{buttonLabel}
			</button>
		{:else if card.button === 'open'}
			<button class="go quiet" onclick={onOpenWorkout}>
				{buttonLabel}
			</button>
		{:else if card.button === 'new-goal'}
			<button class="go quiet" onclick={onNewGoal}>{buttonLabel}</button>
		{/if}
	{/if}
	{#if week}
		<button type="button" class="week" onclick={onWeek}>
			<CoachIcon name="up" size={20} />
			{week}
		</button>
	{/if}
</section>

<style>
	.card {
		display: grid;
		gap: 0.35rem;
		padding: 0.75rem 0.75rem 0.1rem;
		border-radius: 16px;
		background: var(--color-surface);
		box-shadow: 0 10px 30px var(--color-lift);
		position: relative;
	}
	.name {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.name h2,
	.name b {
		font-size: 1.375rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		margin: 0;
	}
	.muted {
		color: var(--color-muted);
		margin: 0;
		font-size: 0.9375rem;
	}
	.muted-line {
		color: var(--color-muted);
		margin: 0;
		font-size: 0.9375rem;
	}
	.warn {
		display: flex;
		gap: 0.4rem;
		align-items: flex-start;
		padding: 0.5rem 0.65rem;
		border-radius: 10px;
		background: var(--color-warn-tint);
		color: var(--color-warn-text);
		font-weight: 550;
		margin: 0;
		font-size: 0.9375rem;
	}
	.warn :global(svg) {
		margin-top: 1px;
	}
	.go {
		width: 100%;
	}
	/* Start carries no fill and no pill: the play icon and the word are the button. */
	.start {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		justify-self: start;
		min-width: 44px;
		min-height: 44px;
		padding: 0 0.25rem;
		border: 0;
		background: none;
		color: var(--color-text);
		font-size: 1rem;
		font-weight: 700;
		cursor: pointer;
	}
	.week {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-height: 44px;
		padding: 0;
		border: 0;
		border-radius: 10px;
		background: none;
		color: var(--color-text);
		font-size: 0.9375rem;
		font-weight: 650;
		white-space: nowrap;
	}
	.week:focus-visible {
		outline-offset: -3px;
	}
</style>
