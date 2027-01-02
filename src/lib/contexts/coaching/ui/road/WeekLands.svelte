<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The week on Home as seven small landscapes: each is the place of that day, its mountains are the workout,
and a mark says what became of it. Tapping one shows that day.
-->
<script lang="ts">
	import type { HomeKind, HomeSteps } from '$lib/ui/art/home.js';
	import Mini from '$lib/ui/art/Mini.svelte';
	import { formatDate } from '$lib/shared-kernel/format';
	import type { RoadDay } from '../../application/queries/coach-road';
	import CoachIcon from './CoachIcon.svelte';
	import { daySaid, dayTime } from './week-words';
	import { messages } from '../messages';

	let {
		days,
		land,
		chosen,
		planned = true,
		ontap
	}: {
		/** The seven days, Monday first. */
		days: readonly RoadDay[];
		/** The kind of landscape of a day and its hills; null hills on a day without a workout. */
		land: (day: RoadDay) => Readonly<{ kind: Exclude<HomeKind, 'new'>; steps: HomeSteps | null }>;
		/** The number of the day in the picture. */
		chosen: number;
		/** Whether there is a plan: without one an empty day is not called rest. */
		planned?: boolean;
		/** Called with the number of the tapped day. */
		ontap: (day: number) => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The width of the strip, in pixels. */
	let w = $state(0);
	/** The width of the picture of a day; the gaps between the days take 4 pixels each. */
	const each = $derived(Math.min(46, Math.round((w - 24) / 7) - 6));
	/** The buttons, to move between them with the arrow keys. */
	let strip = $state<HTMLElement>();
	/** Left and right go to the day beside this one. */
	function keydown(event: KeyboardEvent, at: number) {
		const next = at + ({ ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0);
		if (next === at || next < 0 || next > 6) return;
		event.preventDefault();
		ontap(next);
		strip?.querySelectorAll('button')[next]?.focus();
	}
</script>

<div class="week" role="group" aria-label={m.this_week} bind:this={strip} bind:clientWidth={w}>
	{#each days as day (day.date)}
		{const { kind, steps } = $derived(land(day))}
		<button
			type="button"
			class={{ today: day.today, gone: day.mark === 'open' || day.mark === 'missed' }}
			aria-pressed={chosen === day.d}
			aria-label={m.day_aria(
				formatDate(day.date, 'weekdayDayLong'),
				day.today,
				daySaid(day, planned)
			)}
			onclick={() => ontap(day.d)}
			onkeydown={(event) => keydown(event, day.d)}
		>
			<b>{formatDate(day.date, 'weekdayShort')}</b>
			<i>
				{#if each > 0}
					<Mini place={kind} {steps} w={each} h={Math.round(each * 1.25)} class="land" />
				{/if}
				{#if day.mark === 'done'}
					<em><CoachIcon name="check" size={13} /></em>
				{:else if day.mark === 'missed'}
					<em><CoachIcon name="close" size={13} width={3.4} /></em>
				{:else if day.mark === 'open'}
					<em>?</em>
				{/if}
			</i>
			<span>{dayTime(day, planned)}</span>
		</button>
	{/each}
</div>

<style>
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		align-items: end;
		gap: 4px;
		/* A grid item may not grow past the card with large text. */
		min-width: 0;
	}
	button {
		display: grid;
		/* The day keeps its seventh of the width, whatever its words are. */
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: 0.2rem;
		min-width: 0;
		min-height: 44px;
		padding: 0.25rem 0;
		border: 0;
		border-radius: 14px;
		background: none;
		color: var(--color-text);
		/* Seven days share the width, so large text grows only until they would touch. */
		font-size: min(0.875rem, max(14px, 4vw));
		font-variant-numeric: tabular-nums;
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
	}
	.today {
		background: var(--color-action-soft);
	}
	i {
		position: relative;
		display: block;
		font-style: normal;
	}
	i :global(.land) {
		border-radius: 11px;
	}
	/* The mark sits on the edge, clear of the words above and below. */
	em {
		position: absolute;
		right: -6px;
		bottom: 3px;
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--color-text);
		color: var(--color-surface);
		box-shadow: 0 0 0 2px var(--color-surface);
		font-style: normal;
		font-weight: 750;
	}
	b {
		font-weight: 550;
	}
	.today b {
		font-weight: 800;
	}
	span {
		font-weight: 650;
	}
	button[aria-pressed='true'] i :global(.land) {
		box-shadow:
			0 0 0 1px var(--color-surface),
			0 0 0 4px var(--color-text);
	}
	.gone i :global(.land) {
		filter: grayscale(0.85);
		opacity: 0.75;
	}
</style>
