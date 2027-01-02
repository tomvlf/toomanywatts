<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The week on Home as seven small landscapes: a taller one is a longer day, its hills are the workout, and a
mark says what became of it. Tapping one shows that day.
-->
<script lang="ts">
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { HOME, type HomeKind, type HomeSteps } from '$lib/ui/art/home.js';
	import type { WATER } from '$lib/ui/art/water.js';
	import { waterDrawing, waterKind } from '$lib/ui/art/water-load';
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
		room = 56,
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
		/** The height of the longest day, in pixels. */
		room?: number;
		/** Called with the number of the tapped day. */
		ontap: (day: number) => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The water drawing, loaded only when this week has a day on the water. */
	let waterArt = $state<typeof WATER | null>(null);
	const sport = $derived.by(() => {
		for (const day of days) {
			const own = waterKind(land(day).kind);
			if (own) return own;
		}
		return null;
	});
	$effect(() => {
		let active = true;
		waterArt = null;
		if (sport)
			void waterDrawing(sport, 'home').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});
	/** One day's tile; a water day waits for its own drawing, other days stay on HOME. */
	const tile = (
		kind: Exclude<HomeKind, 'new'>,
		steps: HomeSteps | null,
		width: number,
		height: number
	) =>
		waterKind(kind)
			? (waterArt?.tile(kind, steps, width, height) ?? '')
			: HOME.tile(kind, steps, width, height);
	/** The height of a day without a workout, in pixels. */
	const LOW = 22;
	/** The width of the strip, in pixels. */
	let w = $state(0);
	/** The width of one day; the gaps between them take 4 pixels each. */
	const each = $derived(Math.max(40, Math.round((w - 24) / 7)));
	/** The minutes of a day: ridden when it is done, else planned. */
	const minutesOf = (day: RoadDay) => day.session?.minutes ?? day.riddenMinutes ?? 0;
	/** The minutes of the longest day, and at least an hour. */
	const most = $derived(Math.max(60, ...days.map(minutesOf)));
	/** The height of a day, in pixels. */
	const highOf = (day: RoadDay) =>
		day.mark === 'goal'
			? Math.round(room * 0.75)
			: minutesOf(day)
				? Math.round(18 + (room - 18) * (minutesOf(day) / most))
				: LOW;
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
		{const high = $derived(highOf(day))}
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
			<i style:height="{high}px">
				{#if w}
					<Drawing art={tile(kind, steps, each, high)} box={[0, 0, each, high]} class="land" />
				{/if}
				{#if day.mark === 'done'}
					<em><CoachIcon name="check" size={13} /></em>
				{:else if day.mark === 'missed'}
					<em><CoachIcon name="close" size={13} width={3.4} /></em>
				{:else if day.mark === 'open'}
					<em>?</em>
				{/if}
			</i>
			<b>
				{day.today
					? m.today_narrow(formatDate(day.date, 'weekdayShort'))
					: formatDate(day.date, 'weekdayShort')}
			</b>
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
		gap: 0.3rem;
		min-width: 0;
		min-height: 44px;
		align-content: end;
		padding: 0;
		border: 0;
		border-radius: 12px;
		background: none;
		color: var(--color-muted);
		/* Seven days share the width, so large text grows only until they would touch. */
		font-size: min(0.875rem, max(14px, 4vw));
		font-variant-numeric: tabular-nums;
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
	}
	i {
		position: relative;
		display: block;
		margin-bottom: 0.2rem;
		border-radius: 11px;
		font-style: normal;
	}
	/* Out of the flow, so the drawing never widens its day with large text. */
	i :global(.land) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: inherit;
	}
	em {
		position: absolute;
		left: 50%;
		top: -8px;
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		translate: -50% 0;
		border-radius: 50%;
		background: var(--color-text);
		color: var(--color-surface);
		box-shadow: 0 0 0 2px var(--color-surface);
		font-style: normal;
		font-weight: 750;
	}
	b {
		display: block;
		color: var(--color-text);
		font-weight: 550;
	}
	.today b {
		font-weight: 800;
	}
	button[aria-pressed='true'] i {
		box-shadow:
			0 0 0 2px var(--color-surface),
			0 0 0 5px var(--color-text);
	}
	.gone i :global(.land) {
		filter: grayscale(0.85);
		opacity: 0.75;
	}
</style>
