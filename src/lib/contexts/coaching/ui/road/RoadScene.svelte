<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { RoadSeason, RoadSize, RoadFrame, RoadStop } from './road';
	import { measureRoad, roadFrame, roadRests, weekUnder, goalPlace, spot } from './road';
	import { WORLDS, finishShapes } from '../posters/worlds';
	import { paint, type Paint } from '$lib/ui/poster/shapes';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import CoachIcon from './CoachIcon.svelte';
	import SportGlyph from '../SportGlyph.svelte';
	import type { PosterId } from '../posters/poster';
	import { tone } from '../posters/poster';

	/**
	 * The road: a real vertical scroller with a sticky stage. The bike keeps its height;
	 * you pull the road towards you and the land follows. Pure geometry from road.ts;
	 * this component only writes it to the page.
	 */
	let {
		art,
		season,
		goalName,
		goalLabel,
		goalDays,
		weeks,
		currentWeek,
		onWeekChange,
		onStopTap
	}: {
		art: PosterId;
		season: RoadSeason;
		goalName: string;
		goalLabel: string;
		goalDays: number;
		weeks: readonly { n: number; minutes: number; done: number | null; current: boolean; phase: string }[];
		currentWeek: number | null;
		onWeekChange?: (week: number) => void;
		onStopTap?: (week: number) => void;
	} = $props();

	const calm = $derived(
		typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
	);
	const wide = $derived(typeof innerWidth !== 'undefined' && innerWidth >= 900);

	let pull: HTMLDivElement;
	let stage: HTMLDivElement;
	let cardHeight = $state(0);
	let headHeight = $state(0);
	let pullWidth = $state(0);
	let pullHeight = $state(0);

	const goal = $derived(goalPlace(season));
	const now = $derived(season.now);

	// The opening ride: how far behind today the bike still is.
	let run = $state(0);
	let size = $state<RoadSize | null>(null);
	let frame = $state.raw<RoadFrame | null>(null);

	const place = $derived(() => {
		if (!size || !pull) return now;
		const at = Math.min(goal, Math.max(1, goal - pull.scrollTop / size.step)) - run;
		return at;
	});

	function measure() {
		if (!pull || !stage) return;
		const w = pull.clientWidth;
		const h = pull.clientHeight;
		size = measureRoad(w, h, cardHeight, headHeight, wide);
		stage.style.height = `${h}px`;
		const track = pull.querySelector('#track') as HTMLDivElement;
		if (track) track.style.height = `${h + (goal - 1) * size.step}px`;
	}

	function draw() {
		if (!size) return;
		const at = place();
		frame = roadFrame(size, season, at);
	}

	let rafId = 0;
	function redraw() {
		cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(draw);
	}

	// Scroll handling
	function onScroll() {
		redraw();
	}

	let scrollEndTimer: ReturnType<typeof setTimeout> | null = null;
	function onScrollEnd() {
		if (scrollEndTimer) clearTimeout(scrollEndTimer);
		scrollEndTimer = setTimeout(() => {
			settle();
		}, 120);
	}

	// Keyboard navigation
	function onKeydown(event: KeyboardEvent) {
		const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
		if (!by) return;
		event.preventDefault();
		turn(by);
	}

	let aim: number | null = null;
	function turn(by: number) {
		if (!size) return;
		const rests = roadRests(season);
		const at = place();
		const nearest = rests.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
		const idx = rests.indexOf(nearest);
		aim = Math.min(rests.length - 1, Math.max(0, (aim ?? idx) + by));
		goTo(rests[aim]);
	}

	function goTo(at: number, smooth = true) {
		if (!size || !pull) return;
		pull.scrollTo({
			top: (goal - at) * size.step,
			behavior: smooth && !calm ? 'smooth' : 'instant'
		});
	}

	// Mouse drag
	let grip: { y: number; top: number } | null = null;
	function onPointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && !(event.target as Element).closest('button')) {
			grip = { y: event.clientY, top: pull.scrollTop };
		}
	}
	function onPointerMove(event: PointerEvent) {
		if (grip && pull) pull.scrollTop = grip.top + grip.y - event.clientY;
	}
	function onPointerUp() {
		if (!grip) return;
		grip = null;
		settle();
	}

	function settle() {
		if (grip || run > 0 || !size) return;
		const rests = roadRests(season);
		const at = place();
		const rest = rests.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
		if (Math.abs(rest - at) * size.step > 1.5) goTo(rest);
	}

	function onStopClick(weekIndex: number) {
		const target = weekIndex === currentWeek ? now : weekIndex + 1;
		goTo(target);
		onStopTap?.(weekIndex);
	}

	// Opening ride: once per plan, ride from week 1 to today.
	onMount(() => {
		measure();
		draw();
		if (!calm && season.started) {
			const began = performance.now();
			const ride = (time: number) => {
				const t = Math.min(1, Math.max(0, (time - began - 150) / 1500));
				run = t < 1 ? (now - 1) * (1 - t) ** 3 : 0;
				draw();
				if (t < 1) requestAnimationFrame(ride);
			};
			requestAnimationFrame(ride);
		}
	});

	// Resize handling
	$effect(() => {
		if (pullWidth > 0 && pullHeight > 0) {
			const at = size ? place() + run : now;
			measure();
			goTo(at, false);
			draw();
		}
	});

	const world = $derived(WORLDS[art]);
	const paintRoad = $derived(paint(world.road));

	// Helper for tone colors
	function mix(a: number, b: number, share: number): string {
		const s = Math.min(1, Math.max(0, share));
		return `color-mix(in oklab, var(--g${a}), var(--g${b}) ${Math.round(s * 100)}%)`;
	}
	function toneColor(s: number): string {
		return s < 0.72 ? mix(1, 2, (s - 0.24) / 0.48) : mix(2, 3, (s - 0.72) / 0.4);
	}
</script>

<div
	class="pull"
	bind:this={pull}
	bind:clientWidth={pullWidth}
	bind:clientHeight={pullHeight}
	tabindex="0"
	role="group"
	aria-label="Your season as a road. Arrow up looks ahead, arrow down looks back."
	onscroll={onScroll}
	onkeydown={onKeydown}
	onpointerdown={onPointerDown}
>
	<div id="track">
		<div class="stage" bind:this={stage} bind:clientHeight={headHeight}>
			<svg id="far" aria-hidden="true">
				{#if size}
					<g transform="translate(-40 0)">
						<Shapes shapes={world.back(size.view)} />
					</g>
				{/if}
			</svg>
			<svg id="land" aria-hidden="true">
				{#if frame}
					{#each frame.ridges as ridge, i (i)}
						<path d={ridge.d} fill={ridge.fill} />
					{/each}
					{#if frame.ridden}
						<path
							d={frame.ridden}
							fill={paintRoad}
							stroke={paintRoad}
							stroke-width="2"
							stroke-linejoin="round"
						/>
					{/if}
					{#if frame.dots}
						<path d={frame.dots} fill={paintRoad} />
					{/if}
					{#each frame.beads as bead (bead.index)}
						<circle
							cx={bead.x}
							cy={bead.y}
							r={bead.r}
							fill={bead.index < (currentWeek ?? 0) ? 'var(--paper)' : 'var(--g3)'}
							stroke="var(--paper)"
							stroke-width={bead.ring}
						/>
					{/each}
					<g
						transform="translate({frame.flag.x} {frame.flag.y - frame.flag.lift}) scale({frame.flag.scale}) translate({-frame.flag.x} {-frame.flag.y})"
					>
						<Shapes shapes={finishShapes(world, frame.flag.x, frame.flag.y)} />
					</g>
				{/if}
			</svg>
			<div id="stops">
				{#if frame}
					{#each frame.stops as stop (stop.index)}
						<button
							class="stop"
							class:left={stop.left}
							class:done={stop.index < (currentWeek ?? 0)}
							class:here={stop.here}
							style:transform="translate({stop.x}px, {stop.y}px)"
							style:--size="{stop.size}px"
							style:--s={stop.scale}
							style:z-index={stop.here ? 1 : 0}
							onclick={() => onStopClick(stop.index)}
							aria-label="Week {stop.index + 1}"
						>
							<i>
								{#if stop.here}
									<SportGlyph sport="ride" />
								{:else if stop.index < (currentWeek ?? 0)}
									<CoachIcon name="check" size={18} />
								{:else}
									{stop.index + 1}
								{/if}
							</i>
							<span style:opacity={stop.opacity}>
								{#if stop.here}
									<b>Week {stop.index + 1}</b>
								{:else if stop.index === currentWeek}
									Today
								{:else}
									{weeks[stop.index]?.minutes ?? 0} min
								{/if}
							</span>
						</button>
					{/each}
				{/if}
			</div>
			{#if frame?.end}
				<p class="stop left here" id="end" style:transform="translate({frame.end.x}px, {frame.end.y}px)">
					<span><b>{goalName}</b>{goalLabel}</span>
				</p>
			{/if}
			{#if frame}
				<span
					class="rider"
					id="rider"
					style:transform="translate({frame.rider.x}px, {frame.rider.y}px) rotate({calm ? 0 : frame.rider.turn}deg)"
				>
					<SportGlyph sport="ride" />
				</span>
			{/if}
			<header class="head" bind:clientHeight={headHeight}>
				<div>
					<h1>{goalName}</h1>
					<p>{goalDays} days to go</p>
				</div>
				<button class="round" aria-label="Your plan">
					<CoachIcon name="plan" />
				</button>
			</header>
		</div>
	</div>
</div>

<svelte:window onpointermove={onPointerMove} onpointerup={onPointerUp} />

<style>
	.pull {
		position: absolute;
		inset: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		cursor: grab;
	}
	.pull:active {
		cursor: grabbing;
	}
	.pull:focus-visible {
		outline-offset: -4px;
	}
	.stage {
		position: sticky;
		top: 0;
		overflow: hidden;
		background: var(--sky, var(--color-surface));
		user-select: none;
	}
	.stage > svg {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.head {
		position: absolute;
		z-index: 3;
		inset: 0 0 auto;
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem var(--pad, 1.25rem) 0;
		color: var(--on-sky, var(--color-text));
	}
	h1 {
		font-size: clamp(2rem, 9.4vw, 3.4rem);
		font-weight: 800;
		line-height: 0.98;
		margin: 0;
	}
	.head p {
		margin-top: 0.3rem;
		font-size: 1.0625rem;
		font-weight: 600;
		margin: 0.3rem 0 0;
	}
	.stop {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 44px;
		height: 48px;
		color: var(--paper, var(--color-text));
		will-change: transform;
		border: 0;
		background: none;
		padding: 0;
		cursor: pointer;
	}
	.stop.left {
		left: auto;
		right: 0;
		flex-direction: row-reverse;
		text-align: right;
	}
	.stop i {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--size, 40px);
		height: var(--size, 40px);
		border-radius: 50%;
		background: var(--g3, var(--color-surface-sunken));
		box-shadow: 0 0 0 calc(4px * var(--s, 1)) var(--paper, var(--color-surface));
		font-size: max(13px, calc(1.0625rem * var(--s, 1)));
		font-style: normal;
		font-weight: 700;
	}
	.stop.done i {
		background: var(--paper, var(--color-surface));
		color: var(--ink, var(--color-text));
	}
	.stop span {
		display: grid;
		padding: 0.1rem 0.6rem;
		border-radius: 14px;
		background: var(--g3, var(--color-surface-sunken));
		font-weight: 650;
		line-height: 1.2;
		white-space: nowrap;
	}
	.stop.here span {
		margin-inline: 0.75rem;
		padding: 0.3rem 0.8rem;
	}
	.stop.here b {
		font-size: 1.25rem;
		line-height: 1.1;
	}
	.rider {
		position: absolute;
		z-index: 2;
		left: 0;
		top: 0;
		display: grid;
		place-items: center;
		width: 60px;
		height: 60px;
		margin: -30px 0 0 -30px;
		border-radius: 50%;
		background: var(--paper, var(--color-surface));
		box-shadow:
			0 0 0 5px var(--g3, var(--color-surface-sunken)),
			0 0 0 9px var(--paper, var(--color-surface));
		color: var(--ink, var(--color-text));
		pointer-events: none;
		will-change: transform;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--paper, var(--color-surface));
		color: var(--ink, var(--color-text));
		border: 0;
		cursor: pointer;
	}
</style>
