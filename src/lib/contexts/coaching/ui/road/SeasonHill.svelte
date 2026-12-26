<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { POINTS, outline, ridge, phaseSpans } from '../posters/ridge';
	import { WORLDS, finishShapes } from '../posters/worlds';
	import { paint } from '$lib/ui/poster/shapes';
	import { tone } from '../posters/poster';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import SportGlyph from '../SportGlyph.svelte';
	import type { PosterId } from '../posters/poster';
	import type { RoadWeek } from '../../application/queries/coach-road';

	/**
	 * The small "Your season" hill: scheduled minutes per week as a ridge,
	 * solid up to today, dotted after it.
	 */
	let {
		art,
		sport,
		weeks,
		current,
		goalAsks,
		me
	}: {
		/** The poster of the goal. */
		art: PosterId;
		/** Whose icon rides the hill. */
		sport: string;
		/** The weeks of the plan. */
		weeks: readonly RoadWeek[];
		/** The week with today in it; null before the start and after the end. */
		current: number | null;
		/** The minutes a week the goal asks for; null when unknown. */
		goalAsks: number | null;
		/** Point index of the rider (0 to POINTS-1). */
		me: number;
	} = $props();

	/** The picture on the page. */
	let host: HTMLDivElement;
	/** Its width, in pixels. */
	let w = $state(0);
	/** Its height, in pixels. */
	let h = $state(0);

	/** The landscape of the goal. */
	const world = $derived(WORLDS[art]);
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
	/** The size of the landscape. */
	const view = $derived({
		w,
		h,
		u: Math.min(1.35, Math.max(0.8, h / 440)),
		far: Math.max(place.high + (place.low - place.high) * 0.2, 104 * Math.max(0.8, h / 440))
	});

	// Solid up to today, dotted after.
	const upTo = $derived(
		current !== null ? Math.round(((current + 1) / (weeks.length + 1)) * (POINTS - 1)) : 0
	);

	/** The line of the road between two points. */
	const track = (from: number, to: number) => {
		let d = '';
		for (let i = from; i <= to; i++) {
			d += `${i === from ? 'M' : 'L'}${place.x(i).toFixed(1)} ${place.ys[i]!.toFixed(1)}`;
		}
		return d;
	};

	/** The color of the road. */
	const stroke = $derived(paint(world.road));
	/** How thick the road is, in pixels. */
	const thick = $derived(world.dashes ? 11 : 7);

	/** The parts of the season, with the place of their names. */
	const phases = $derived(
		phaseSpans(weeks).map((span) => ({
			...span,
			edge: Math.round((span.from / (weeks.length + 1)) * (POINTS - 1)),
			middle: Math.round(((span.from + span.weeks / 2) / (weeks.length + 1)) * (POINTS - 1)),
			share: span.weeks / weeks.length
		}))
	);

	/** The drawing at the goal. */
	const finish = $derived(finishShapes(world, place.x(POINTS - 1), place.ys[POINTS - 1]!));

	/** Where the rider is, from the left. */
	const riderX = $derived(place.x(me));
	/** Where the rider is, from the top. */
	const riderY = $derived(place.ys[me]!);
</script>

<div class="hill" bind:this={host} bind:clientWidth={w} bind:clientHeight={h}>
	{#if ready}
		<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Your season as a climb">
			<Shapes shapes={world.back(view)} />
			{#each place.layers as layer, index (index)}
				<path d={layer} fill={paint(tone(art, `ground-${index + 1}`))} />
			{/each}
			{#each phases as phase (phase.from)}
				{#if phase.edge > 0 && phase.share * (w - pad * 2) > phase.name.length * 8 + 8}
					<text x={place.x(phase.middle)} y={place.low - 11} text-anchor="middle">
						{phase.name}
					</text>
				{/if}
			{/each}
			{#if upTo > 0}
				<path d={`M0 ${place.ys[0]}H${place.x(0)}`} {stroke} stroke-width={thick} />
				<path
					d={track(0, upTo)}
					fill="none"
					{stroke}
					stroke-width={thick}
					stroke-linejoin="round"
					stroke-linecap="round"
				/>
			{/if}
			{#if upTo < POINTS - 1}
				<path
					d={track(Math.min(POINTS - 1, upTo + 2), POINTS - 1)}
					fill="none"
					{stroke}
					stroke-width={thick}
					stroke-linejoin="round"
					stroke-linecap="round"
					stroke-dasharray="1 {thick * 1.8}"
				/>
			{/if}
			<Shapes shapes={finish} />
			<g transform="translate({riderX} {riderY - 15})">
				<circle
					r="17"
					fill="var(--poster-paper)"
					stroke={paint(tone(art, 'ground-3'))}
					stroke-width="3"
				/>
				<g transform="translate(-11 -12)" color="var(--poster-ink)">
					<SportGlyph {sport} size={22} />
				</g>
			</g>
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
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	text {
		fill: var(--poster-paper);
		font-size: 0.9375rem;
		font-weight: 600;
	}
</style>
