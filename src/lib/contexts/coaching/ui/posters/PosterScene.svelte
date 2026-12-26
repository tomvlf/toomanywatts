<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { SetupSeason } from '../../application/dto';
	import { hours } from '$lib/shared-kernel/format';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import { tone, type PosterId } from './poster';
	import { POINTS, between, outline, phaseSpans, ridge, sketch } from './ridge';
	import { paint } from '$lib/ui/poster/shapes';
	import { WORLDS, finishShapes, type View } from './worlds';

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
		overlap = 26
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
	} = $props();

	/** How long the hill takes to change, in milliseconds. */
	const TIME = 560;
	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** The widths of the two labels, in pixels. */
	let pills = $state<Record<'peak' | 'goal', number>>({ peak: 0, goal: 0 });

	/** The landscape of this goal. */
	const world = $derived(WORLDS[art]);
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
	/** The size of the landscape. */
	const view = $derived<View>({
		w,
		h,
		u: Math.min(1.35, Math.max(0.8, h / 440)),
		far: Math.max(place.high + (place.low - place.high) * 0.2, title + 104 * Math.max(0.8, h / 440))
	});
	// Drawn once per size: only what stands on the season moves with it.
	const backdrop = $derived(ready ? world.back(view) : []);
	/** The point of the outline at a part of the width. */
	const at = (share: number) =>
		Math.min(
			POINTS - 1,
			Math.max(0, Math.round(((share * w - pad) / (w - pad * 2)) * (POINTS - 1)))
		);
	/** What stands on the hill, such as trees. */
	const standing = $derived(
		ready && world.stand
			? world.stand(view, {
					y: (share) => place.ys[at(share)]!,
					free: (share) => Math.abs(share * w - place.x(place.peak)) > 84
				})
			: []
	);
	/** The drawing at the goal. */
	const end = $derived(finishShapes(world, place.x(POINTS - 1), place.ys[POINTS - 1]!));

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
		season?.peak ? `${hours(season.peak.minutes)}${w < 340 ? '' : ' a week'}` : null
	);
	/** Centered over the peak, but beside the goal's marker rather than over it. */
	const inside = (x: number, width: number) =>
		Math.max(
			12,
			Math.min(place.x(POINTS - 1) - (world.finish === 'gate' ? 64 : 40) - width, x - width / 2)
		);
	/** What the picture shows, for people who hear the page. */
	const label = $derived(
		season?.peak
			? `Season climb: ${season.weeks.length} weeks, biggest week ${hours(season.peak.minutes)}, week ${season.peak.week}`
			: 'Season climb, not planned yet'
	);
</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h}>
	{#if ready}
		<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
			<Shapes shapes={backdrop} />
			<Shapes shapes={standing} />
			{#if short}
				<path
					d={`M0 ${place.high}H${w}`}
					stroke={paint(tone(art, 'ink'))}
					stroke-width="2"
					stroke-dasharray="2 7"
					stroke-linecap="round"
				/>
			{/if}
			{#each place.layers as layer, index (index)}
				<path
					d={layer}
					fill={paint(tone(art, `ground-${index + 1}`))}
					stroke={world.lanes && index ? paint(world.lanes) : undefined}
					stroke-width="2.5"
				/>
			{/each}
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
			<path
				d={place.road}
				fill="none"
				stroke={paint(world.road)}
				stroke-width={world.dashes ? 12 : 7}
				stroke-linejoin="round"
				stroke-linecap="round"
				stroke-dasharray={season ? undefined : world.dashes ? '1 19' : '1 13'}
			/>
			{#if world.dashes && season}
				<path
					d={place.road}
					fill="none"
					stroke={paint(world.dashes)}
					stroke-width="2.5"
					stroke-dasharray="9 11"
				/>
			{/if}
			<Shapes shapes={end} />
			<circle
				cx={place.x(0)}
				cy={place.ys[0]}
				r="8"
				fill={paint('paper')}
				stroke={paint(tone(art, 'ground-3'))}
				stroke-width="4"
			/>
		</svg>
		{#if short}
			<span
				class="pill"
				bind:clientWidth={pills.goal}
				style:left="12px"
				style:top={`${place.high - 15}px`}
			>
				Goal {hours(wanted!)}
			</span>
		{/if}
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
