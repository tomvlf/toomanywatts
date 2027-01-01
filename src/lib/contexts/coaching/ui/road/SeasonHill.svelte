<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { POINTS, outline, ridge, phaseSpans } from '../posters/ridge';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { SEASON } from '$lib/ui/art/season.js';
	import type { GoalLook } from '$lib/ui/art/goals.js';
	import { landOf, loadLand } from '../posters/land';
	import type { PosterId } from '../posters/poster';
	import type { RoadWeek } from '../../application/queries/coach-road';
	import { messages } from '../messages';

	/**
	 * The small "Your season" hill: scheduled minutes per week as a ridge,
	 * with a bright road up to today.
	 */
	let {
		art,
		sport,
		weeks,
		current,
		goalAsks,
		me,
		who = 'man'
	}: {
		/** The poster of the goal. */
		art: PosterId;
		/** The plan's sport: you run or ride over the hill. */
		sport: string;
		/** The weeks of the plan. */
		weeks: readonly RoadWeek[];
		/** The week with today in it; null before the start and after the end. */
		current: number | null;
		/** The minutes a week the goal asks for; null when unknown. */
		goalAsks: number | null;
		/** Point index of the rider (0 to POINTS-1). */
		me: number;
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The picture on the page. */
	let host: HTMLDivElement;
	/** Its width, in pixels. */
	let w = $state(0);
	/** Its height, in pixels. */
	let h = $state(0);
	/** The land of this goal, with its water drawing when it has one. */
	let look = $state<GoalLook>(untrack(() => landOf(art)));
	$effect(() => {
		let active = true;
		look = landOf(art);
		void loadLand(art)
			.then((value) => {
				if (active) look = value;
			})
			.catch(() => {
				if (active) look = landOf(art);
			});
		return () => {
			active = false;
		};
	});

	/** The planned minutes of each week. */
	const minutes = $derived(weeks.map((wk) => wk.minutes));
	/** The minutes a week at the top of the hill. */
	const top = $derived(Math.max(goalAsks ?? 0, ...minutes, 300));
	/** The height at each point. */
	const heights = $derived(outline(minutes, top));

	/** True once the size is known. */
	const ready = $derived(w > 0 && h > 0);
	/** The empty space at both sides, in pixels. */
	const pad = $derived(Math.max(22, w * 0.035));
	/** Where the hill stands in the picture. */
	const place = $derived(ridge(heights, w, h, 0, 0, pad));
	/** The point of today; 0 before the season starts. */
	const upTo = $derived(
		current !== null ? Math.round(((current + 1) / (weeks.length + 1)) * (POINTS - 1)) : 0
	);
	/** The land, the hill and you on it. */
	const drawing = $derived.by(() => {
		if (!ready) return '';
		const points = place.ys.map((y, i) => [place.x(i), y] as const);
		return (
			(look.season ? '' : SEASON.back(look, { w, h, high: place.high })) +
			SEASON.land(look, {
				w,
				h,
				layers: place.layers,
				points,
				done: upTo || null,
				me,
				who,
				run: sport === 'run'
			})
		);
	});

	/** The parts of the season, with the place of their names. */
	const phases = $derived(
		phaseSpans(weeks).map((span) => ({
			...span,
			edge: Math.round((span.from / (weeks.length + 1)) * (POINTS - 1)),
			middle: Math.round(((span.from + span.weeks / 2) / (weeks.length + 1)) * (POINTS - 1)),
			share: span.weeks / weeks.length
		}))
	);
</script>

<div class="hill" bind:this={host} bind:clientWidth={w} bind:clientHeight={h}>
	{#if ready}
		<Drawing art={drawing} box={[0, 0, w, h]} class="layer" />
		<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={m.season_climb_aria}>
			{#each phases as phase (phase.from)}
				{#if phase.edge > 0 && phase.share * (w - pad * 2) > phase.name.length * 8 + 8}
					<text x={place.x(phase.middle)} y={place.low - 11} text-anchor="middle">
						{phase.name}
					</text>
				{/if}
			{/each}
		</svg>
	{/if}
</div>

<style>
	.hill {
		position: relative;
		height: 170px;
		border-radius: 18px;
		overflow: hidden;
		background: var(--poster-sky, var(--color-surface-sunken));
	}
	svg,
	.hill :global(.layer) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	text {
		fill: var(--poster-paper);
		font-size: 0.9375rem;
		font-weight: 600;
	}
</style>
