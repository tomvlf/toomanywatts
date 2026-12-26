<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The top of the library page, where the athlete slides along a road to choose how long and taps how
hard.
-->
<script lang="ts">
	import { hours } from '$lib/shared-kernel/format';
	import { onMount, untrack, type Snippet } from 'svelte';
	import type { SportId } from '$lib/shared-kernel/sports';
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import { paint, type Shape } from '$lib/ui/poster/shapes';
	import { FEELS, type Feel } from '../../application/dto';
	import {
		back,
		front,
		land,
		place,
		profile,
		sceneColors,
		small,
		stand,
		type SceneBox
	} from './scenes';
	import LibraryIcon, { sportIcon } from './LibraryIcon.svelte';
	import { bigLength } from './length';

	/**
	 * How long and how hard, asked by one landscape: the road is the time slider, as steep as the
	 * effort. A real range input lies invisibly over it; the rider on the road shows where it stands.
	 */
	let {
		sport,
		feel = $bindable(),
		minutes = $bindable(),
		counts,
		top
	}: {
		/** The chosen sport. */
		sport: SportId;
		/** The chosen effort. */
		feel: Feel;
		/** The chosen length in minutes. */
		minutes: number;
		/** How many workouts there are per five minutes, 20 to 180; empty while loading. */
		counts: readonly number[];
		/** The page's title and tools, standing on the sky. */
		top: Snippet;
	} = $props();

	/** The road's margin on both sides; the slider's thumb is as wide as the two together. */
	const PAD = 42;
	/** The slider starts below the page's buttons. */
	const SLIDER_TOP = 64;
	/** How long the road takes to change shape, in milliseconds. */
	const MORPH_MS = 520;

	/** The whole block. */
	let ask: HTMLElement;
	/** The large number. */
	let number: HTMLElement;
	/** The bars below the road. */
	let tape: HTMLElement;
	/** The size of the drawing; null until it is measured. */
	let box = $state.raw<SceneBox | null>(null);
	/** The road as it stands now; it moves to the chosen effort's own shape. */
	let heights = $state.raw(untrack(() => profile(feel)));
	/** The scene that is fading out, with a number so each change starts its own fade. */
	let was = $state.raw<{ id: number; shapes: readonly Shape[] } | null>(null);
	/** The effort that is drawn now. */
	let drawn = untrack(() => feel);
	/** The number of the planned drawing step, to cancel it. */
	let clock = 0;

	/** Where the chosen length lies between 20 and 180 minutes, from 0 to 1. */
	const share = $derived((minutes - 20) / 160);
	/** Where the road lies. */
	const placed = $derived(box && place(heights, box));
	/** The colors of this landscape. */
	const colors = $derived(sceneColors(feel));
	/** What lies behind the road. */
	const scenery = $derived(box ? back(feel, box) : []);
	/** The road and what stands around it. */
	const ground = $derived(
		box && placed
			? [...stand(feel, box, placed), ...land(feel, box, placed), ...front(feel, box, placed)]
			: []
	);
	/** Where the rider stands, leaning with the slope. */
	const rider = $derived.by(() => {
		if (!placed) return '';
		const lean = Math.atan2(
			placed.y(share + 0.02) - placed.y(share - 0.02),
			placed.x(share + 0.02) - placed.x(share - 0.02)
		);
		const up = 20;
		const x = placed.x(share) + Math.sin(lean) * up;
		const y = placed.y(share) - Math.cos(lean) * up;
		return `translate(${x}px, ${y}px) rotate(${Math.max(-0.45, Math.min(0.35, lean))}rad)`;
	});
	/** One bar for each length: the higher, the more workouts there are. */
	const bars = $derived.by(() => {
		if (!box || !counts.length) return [];
		const most = Math.max(...counts, 1);
		const wide = (box.w - PAD * 2) / 32 - 3;
		const step = (box.w - PAD * 2) / 32;
		return counts.map((count, i) => {
			const height = count ? 4 + 56 * Math.sqrt(count / most) : 0;
			return {
				x: PAD + i * step - wide / 2,
				y: 60 - height,
				width: wide,
				height,
				near: Math.abs(i - (minutes - 20) / 5) <= 1
			};
		});
	});
	/** The icon on the rider. */
	const icon = $derived(sportIcon(sport));

	/** Measure the block and work out where everything goes. */
	function measure() {
		const { width: w, height: h, top: from } = ask.getBoundingClientRect();
		const foot = tape.getBoundingClientRect().top - from - 6;
		const under = number.getBoundingClientRect().bottom - from;
		// The number stands on the sky: only a wall climbs past it, at the far end.
		const rise = Math.min(foot - 22 - under, w * 0.42);
		const u = Math.min(1.7, Math.max(0.8, rise / 105));
		const next: SceneBox = {
			w,
			h,
			pad: PAD,
			foot,
			low: foot - 14,
			rise,
			top: 66 + 60 * u,
			far: under + (foot - under) * 0.3,
			u
		};
		// Only a real change of size draws again, not the first report of the observer.
		if (JSON.stringify(next) !== JSON.stringify(box)) box = next;
	}

	/** Another effort: the old scenery fades while the road itself rises or falls to the new one. */
	function choose(next: Feel) {
		if (next === feel) return;
		const old = [...scenery, ...ground];
		feel = next;
		move(old);
	}
	/**
	 * Let the road change slowly into the new one, or at once for people who asked for less movement.
	 */
	function move(old: readonly Shape[]) {
		drawn = feel;
		cancelAnimationFrame(clock);
		const to = profile(feel);
		if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			heights = to;
			was = null;
			return;
		}
		was = { id: (was?.id ?? 0) + 1, shapes: old };
		const from = heights;
		let began: number | null = null;
		/** Draw one moment of that change. */
		const step = (now: number) => {
			began ??= now;
			const t = Math.min(1, (now - began) / MORPH_MS);
			const left = (1 - t) ** 3;
			heights = t < 1 ? to.map((value, i) => value + (from[i]! - value) * left) : to;
			if (t < 1) clock = requestAnimationFrame(step);
			else was = null;
		};
		clock = requestAnimationFrame(step);
	}
	// A choice made elsewhere, such as the one Back restores, shows its own road at once.
	$effect(() => {
		if (feel === drawn) return;
		drawn = feel;
		cancelAnimationFrame(clock);
		was = null;
		heights = profile(feel);
	});

	onMount(() => {
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(ask);
		void document.fonts?.ready.then(measure);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(clock);
		};
	});
</script>

<section
	class="ask"
	bind:this={ask}
	aria-label="Time and effort"
	style:--scene-ink={paint(colors.ink)}
	style:--scene-foot={paint(colors.ground3)}
>
	{#if box}
		<svg class="scene" viewBox="0 0 {box.w} {box.h}" aria-hidden="true">
			<Shapes shapes={scenery} />
			<Shapes shapes={ground} />
			{#key was?.id}
				{#if was}<g class="was"><Shapes shapes={was.shapes} /></g>{/if}
			{/key}
		</svg>
	{/if}
	<div class="top">{@render top()}</div>
	<label class="big" for="time" bind:this={number}>
		{#each bigLength(minutes) as part, i (i)}{#if part.unit}<small>{part.text}</small>{:else}<span>
					{part.text}
				</span>{/if}{/each}
	</label>
	<div class="climb"></div>
	<div class="bars" bind:this={tape}>
		{#if box}
			<svg viewBox="0 0 {box.w} 60" preserveAspectRatio="none" aria-hidden="true">
				{#each bars as bar, i (i)}
					<rect
						x={bar.x}
						y={bar.y}
						width={bar.width}
						height={bar.height}
						rx="2"
						fill={paint('paper')}
						fill-opacity={bar.near ? 1 : 0.28}
					/>
				{/each}
			</svg>
		{/if}
	</div>
	<input
		id="time"
		type="range"
		min="20"
		max="180"
		step="5"
		bind:value={minutes}
		aria-label="How long"
		aria-valuetext={minutes >= 180 ? '3 h or more' : hours(minutes)}
		style:height={box ? `${box.foot + 6 - SLIDER_TOP}px` : null}
	/>
	<span class="rider" aria-hidden="true" style:transform={rider}>
		<svg viewBox="0 0 7 12" width="7" height="12"><path d="M6 1 1 6l5 5" /></svg>
		{#if icon}<LibraryIcon name={icon} size={26} />{/if}
		<svg viewBox="0 0 7 12" width="7" height="12"><path d="m1 1 5 5-5 5" /></svg>
	</span>
	<div class="feel" role="group" aria-label="How hard">
		{#each FEELS as { id, label } (id)}
			<button type="button" aria-pressed={feel === id} onclick={() => choose(id)}>
				<svg viewBox="0 0 96 92" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
					<Shapes shapes={small(id, 96, 92)} />
				</svg>
				<span>{label}</span>
			</button>
		{/each}
	</div>
</section>

<style>
	/* The numbers are the prototype's: docs/prototypes/library/1-time-and-legs.html. */
	.ask {
		--tool: var(--poster-paper);
		--on-tool: var(--poster-ink);
		--accent: var(--scene-ink);
		--on-accent: var(--poster-paper);
		position: relative;
		display: flex;
		flex-direction: column;
		padding: 0.75rem var(--pad) 2.5rem;
		overflow: hidden;
		background: var(--scene-foot);
		color: var(--scene-ink);
	}
	.ask > * {
		position: relative;
	}
	.ask > .scene {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.was {
		animation: fade 0.45s ease-out forwards;
	}
	@keyframes fade {
		to {
			opacity: 0;
		}
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		min-height: 48px;
		z-index: 1;
	}
	.big {
		display: flex;
		align-items: baseline;
		gap: 0.06em;
		width: fit-content;
		margin-top: 0.35rem;
		font-size: clamp(4.25rem, 21vw, 6rem);
		font-weight: 700;
		line-height: 0.95;
		letter-spacing: -0.05em;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	.big small {
		margin-right: 0.2em;
		font-size: 0.42em;
		letter-spacing: -0.02em;
	}
	.climb {
		flex: 1 0 150px;
	}
	.bars {
		height: 44px;
		margin-bottom: 0.75rem;
	}
	.bars svg {
		position: absolute;
		inset: 0 calc(var(--pad) * -1);
		width: calc(100% + var(--pad) * 2);
		height: 100%;
	}
	/* The slider lies over the whole scene. */
	.ask input {
		appearance: none;
		position: absolute;
		inset: 64px 0 auto;
		display: block;
		width: 100%;
		height: 44px;
		margin: 0;
		background: none;
		cursor: grab;
		touch-action: pan-y;
	}
	.ask input::-webkit-slider-runnable-track {
		height: 100%;
		background: transparent;
	}
	.ask input::-moz-range-track {
		height: 100%;
		background: transparent;
	}
	.ask input::-webkit-slider-thumb {
		appearance: none;
		width: 84px;
		height: 100%;
		margin: 0;
		border: 0;
		background: transparent;
	}
	.ask input::-moz-range-thumb {
		width: 84px;
		height: 100%;
		border: 0;
		background: transparent;
	}
	.ask input:focus-visible {
		outline: none;
	}
	.ask > .rider {
		position: absolute;
		top: -22px;
		left: -36px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		width: 72px;
		height: 44px;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		box-shadow: 0 0 0 4px var(--scene-foot);
		pointer-events: none;
		will-change: transform;
	}
	.rider > svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	input:focus-visible + .rider {
		outline: 3px solid var(--poster-paper);
		outline-offset: 5px;
	}
	.feel {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
	}
	.feel button {
		position: relative;
		display: grid;
		align-items: end;
		justify-items: center;
		height: 80px;
		padding-bottom: 5px;
		border-radius: 16px;
		overflow: hidden;
		color: var(--poster-paper);
		font-weight: 650;
	}
	.feel svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.feel span {
		position: relative;
	}
	.feel [aria-pressed='true'] {
		box-shadow:
			0 0 0 3px var(--scene-foot),
			0 0 0 6px var(--poster-paper);
	}
	@media (max-height: 700px) {
		.big {
			font-size: 3.6rem;
		}
		.climb {
			flex-basis: 84px;
		}
		.bars {
			height: 28px;
			margin-bottom: 0.6rem;
		}
		.feel button {
			height: 60px;
		}
	}
	@media (min-width: 1000px) {
		/* As high as the screen, and it stays there while the list beside it scrolls. */
		.ask {
			position: sticky;
			top: 0;
			align-self: start;
			min-height: 100dvh;
			padding: 1.75rem var(--pad) 2rem;
		}
		.big {
			margin-top: 1.5rem;
			font-size: clamp(6rem, 10vw, 10rem);
		}
		.bars {
			height: 72px;
			margin-bottom: 1.25rem;
		}
		.feel {
			gap: 12px;
		}
		.feel button {
			height: 116px;
			padding-bottom: 9px;
		}
	}
</style>
