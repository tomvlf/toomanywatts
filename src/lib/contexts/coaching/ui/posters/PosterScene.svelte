<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { SetupSeason } from '../../application/dto';
	import { hours } from '$lib/shared-kernel/format';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { SEASON } from '$lib/ui/art/season.js';
	import type { GoalLook } from '$lib/ui/art/goals.js';
	import { landOf, loadLand } from './land';
	import { tone, type PosterId } from './poster';
	import { POINTS, between, outline, phaseSpans, ridge, sketch } from './ridge';
	import { paint } from '$lib/ui/poster/shapes';
	import { messages } from '../messages';

	/**
	 * The chosen poster as a landscape, with the season as its front hill: scheduled minutes per
	 * week, on a scale that ends at what the goal asks for. Without a season the hill is a dotted
	 * sketch that carries no data. The same numbers are in the season table below the setup.
	 */
	let {
		art,
		season,
		full,
		title,
		overlap = 26,
		who = 'man'
	}: {
		/** The poster to draw. */
		art: PosterId;
		/** The season; null when there is none yet. */
		season: SetupSeason | null;
		/** Weekly minutes at full height. */
		full: number;
		/** Where the scene's own heading ends, in px from the top. */
		title: number;
		/** How far the sheet below covers the scene. */
		overlap?: number;
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** How long the hill takes to change, in milliseconds. */
	const TIME = 560;
	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** The widths of the two labels, in pixels. */
	let pills = $state<Record<'peak' | 'goal', number>>({ peak: 0, goal: 0 });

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
	/** The outline the hill moves to. */
	const target = $derived(
		season
			? outline(
					season.weeks.map((week) => week.scheduledMinutes),
					full
				)
			: sketch()
	);
	/** The outline that is drawn now. */
	let shape = $state.raw<readonly number[]>(Array<number>(POINTS).fill(0.08));

	// One clock moves the hill from what is drawn now to the new season.
	$effect(() => {
		const to = target;
		const from = untrack(() => shape);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			shape = to;
			return;
		}
		let frame = 0;
		let began: number | null = null;
		/** Called for every picture while one poster turns into the next. */
		const step = (now: number) => {
			began ??= now;
			const t = (now - began) / TIME;
			shape = between(from, to, t);
			if (t < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});

	/** True once the size is known. */
	const ready = $derived(w > 0 && h > 0);
	/** The empty space at both sides, in pixels. */
	const pad = $derived(Math.max(22, w * 0.035));
	/** Where the hill stands in the picture. */
	const place = $derived(ridge(shape, w, h, title, overlap, pad));
	/** The sky and the far land: drawn once for each size, the hill moves in front of it. */
	const backdrop = $derived(
		ready && !look.season ? SEASON.back(look, { w, h, high: place.high, title }) : ''
	);
	/** The hill with its road, the finish and you at the start. */
	const hill = $derived(
		ready
			? SEASON.land(look, {
					w,
					h,
					layers: place.layers,
					points: place.ys.map((y, i) => [place.x(i), y] as const),
					who,
					water: 1
				})
			: ''
	);

	/** A week's place along the hill, where 0.5 is halfway between week one and week two. */
	const along = (week: number) =>
		Math.round(((week + 1) / ((season?.weeks.length ?? 0) + 1)) * (POINTS - 1));
	/** The parts of the season, with the place of their names. */
	const phases = $derived(
		(season ? phaseSpans(season.weeks) : []).map((span) => {
			const wide = (span.weeks / season!.weeks.length) * (w - pad * 2);
			return {
				...span,
				middle: place.x(along(span.from + span.weeks / 2 - 0.5)),
				edge: along(span.from - 0.5),
				fits: wide > span.name.length * 8 + 8
			};
		})
	);

	/** The minutes a week the goal asks for; null when unknown. */
	const wanted = $derived(season?.required?.weeklyMinutes ?? null);
	/** Whether the plan stays below what the goal asks. */
	const short = $derived(!!season?.peak && wanted !== null && season.peak.minutes < wanted);
	/** The hours of the biggest week, in words. */
	const peak = $derived(
		season?.peak ? (w < 340 ? hours(season.peak.minutes) : m.a_week(hours(season.peak.minutes))) : null
	);
	/** Centered over the peak, but beside the goal's marker rather than over it. */
	const inside = (x: number, width: number) =>
		Math.max(12, Math.min(place.x(POINTS - 1) - 64 - width, x - width / 2));
	/** What the picture shows, for people who hear the page. */
	const label = $derived(
		season?.peak
			? m.season_climb_label(
					season.weeks.length,
					hours(season.peak.minutes),
					season.peak.week
				)
			: m.season_climb_empty
	);
</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h}>
	{#if ready}
		<Drawing art={backdrop} box={[0, 0, w, h]} class="layer" />
		<Drawing art={hill} box={[0, 0, w, h]} class="layer" />
		<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
			{#if short}
				<path
					d={`M0 ${place.high}H${w}`}
					stroke={paint(tone(art, 'ink'))}
					stroke-width="2"
					stroke-dasharray="2 7"
					stroke-linecap="round"
				/>
			{/if}
			{#each phases as phase (phase.from)}
				{#if phase.from > 0}
					<path
						d={`M${place.x(phase.edge)} ${place.low}V${place.ys[phase.edge]! + 8}`}
						stroke={paint('paper')}
						stroke-opacity="0.45"
						stroke-width="1.5"
						stroke-dasharray="3 5"
					/>
				{/if}
				{#if phase.fits}
					<text x={phase.middle} y={place.low - 11} text-anchor="middle">{phase.name}</text>
				{/if}
			{/each}
		</svg>
		{#if short}
			<span
				class="pill"
				bind:clientWidth={pills.goal}
				style:left="12px"
				style:top={`${place.high - 15}px`}
			>
				{m.goal_hours(hours(wanted!))}
			</span>		{/if}
		{#if peak}
			<span
				class="pill"
				bind:clientWidth={pills.peak}
				style:left={`${inside(place.x(place.peak), pills.peak)}px`}
				style:top={`${place.ys[place.peak]! - 46}px`}
			>
				{peak}
			</span>
		{/if}
	{/if}
</div>

<style>
	.scene {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	svg,
	.scene :global(.layer) {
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
	.pill {
		position: absolute;
		box-sizing: border-box;
		height: 1.875rem;
		padding: 0 0.75rem;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.875rem;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
</style>
