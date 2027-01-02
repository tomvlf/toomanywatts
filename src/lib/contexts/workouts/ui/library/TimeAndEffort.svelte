<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The top of the library page, where the athlete slides along a road to choose how long and taps how
hard.
-->
<script lang="ts">
	import { hours } from '$lib/shared-kernel/format';
	import { effortName } from '$lib/shared-kernel/effort';
	import { onDestroy, onMount, untrack, type Snippet } from 'svelte';
	import type { Person } from '$lib/ui/art/figure-files';
	import { LIBRARY, type LibraryStage } from '$lib/ui/art/library.js';
	import Mini from '$lib/ui/art/Mini.svelte';
	import { paintSlide } from '$lib/ui/art/scenes';
	import { sidePictures } from '$lib/ui/art/side-pictures';
	import { FEELS, type Feel } from '../../application/dto';
	import { messages } from '../messages';
	import { bigLength } from './length';

	/**
	 * How long and how hard, asked by one landscape: how hard is the land, and how long is how far along
	 * its road you are. A real range input lies invisibly over it; you on the road show where it stands.
	 */
	let {
		feel = $bindable(),
		minutes = $bindable(),
		counts,
		top,
		sport,
		who = 'man'
	}: {
		/** The chosen effort. */
		feel: Feel;
		/** The chosen length in minutes. */
		minutes: number;
		/** How many workouts there are per five minutes, 20 to 180; empty while loading. */
		counts: readonly number[];
		/** The page's title and tools, standing on the sky. */
		top: Snippet;
		/** The sport whose landscape this is. */
		sport: string;
		/** Man or woman, as chosen on the Athlete page. */
		who?: Person;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The shortest and the longest time, in minutes. */
	const [FROM, TO] = [20, 180];
	/** The stones beside the road: every hour. */
	const STONES = [60, 120, 180];
	const LABELS = STONES.map((stone) => hours(stone));
	/** The slider starts below the page's buttons. */
	const SLIDER_TOP = 64;
	/** How long the land of another effort takes to appear, in milliseconds. */
	const FADE_MS = 380;
	/** The work of a typical workout of each effort, for the mountain on its button. */
	const WORK: Readonly<Record<Feel, number>> = {
		easy: 0.5,
		medium: 0.8,
		hard: 0.92,
		'all-out': 1
	};

	/** The whole block. */
	let ask: HTMLElement;
	/** The large number. */
	let number: HTMLElement;
	/** The bars below the road. */
	let tape: HTMLElement;
	/** The canvas with the land. */
	let canvas: HTMLCanvasElement;
	/** The size of the land and the place of the words on it; null until it is measured. */
	let box = $state.raw<Readonly<{ w: number; h: number; words: number; q: number }> | null>(null);

	/** The width of the four buttons together, and a bit more than that of one. */
	let row = $state(0);
	const wide = $derived(Math.ceil(row / 4));

	/** How far along the road a length is, from 0 to 1. */
	const share = (length: number) => (length - FROM) / (TO - FROM);
	/** The land of this sport and effort, measured. */
	const stage = $derived(
		box && LIBRARY.stage(sport, feel, { ...box, stones: STONES.map((stone) => share(stone)) })
	);

	/** A land with its pictures. */
	type Ready = Readonly<{
		now: LibraryStage;
		name: string;
		layers: readonly ImageBitmap[];
		picture: ImageBitmap | null;
		moves: ImageBitmap | null;
	}>;
	/** The land on the canvas; null until the first one is painted. */
	let shown = $state.raw<Ready | null>(null);
	/** The colors of what is on the canvas, so the words never stand on a sky they cannot be read on. */
	const look = $derived(shown?.now ?? stage);
	/** Where you are on the road, in pixels; null before the first picture. */
	let spot: number | null = null;
	/** How far your legs or arms have turned. */
	let turned = 0;
	/** The next step of a movement. */
	let step = 0;
	/** Whether the page is still open. */
	let open = true;
	/** The pictures of you. */
	const you = sidePictures();
	/** The lands that were painted before, for the way back to an effort. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a store the picture does not follow
	const lands = new Map<string, Promise<ImageBitmap[]>>();
	/** Forgets painted lands until `most` are left, and gives their memory back. */
	function forget(most: number) {
		for (const [name, land] of lands) {
			if (lands.size <= most) return;
			lands.delete(name);
			land.then(
				(layers) => layers.forEach((layer) => layer.close()),
				() => undefined
			);
		}
	}
	onDestroy(() => {
		open = false;
		cancelAnimationFrame(step);
		forget(0);
	});

	/** The land in layers, from the worker or from before. */
	function landOf({ scene }: LibraryStage, name: string) {
		const known = lands.get(name);
		// The last one used is the last one to go.
		lands.delete(name);
		const made = known ?? paintSlide(scene);
		lands.set(name, made);
		made.catch(() => lands.delete(name));
		forget(5);
		return made;
	}
	/** Paints you at your place; `old` is the land that disappears below the new one. */
	function draw(day: Ready, phase: number | null, old: Ready | null = null, fade = 1) {
		const { w, h, q } = day.now.view;
		const [W, H] = [Math.round(w * q), Math.round(h * q)];
		if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
		const ctx = canvas.getContext('2d', { alpha: false })!;
		ctx.setTransform(q, 0, 0, q, 0, 0);
		/** Paints one land with you in it. */
		const one = ({ now, layers, picture, moves }: Ready) => {
			const moving = phase !== null && moves;
			LIBRARY.paint(ctx, now, {
				layers,
				picture: moving || picture,
				labels: LABELS,
				x: spot!,
				phase: moving ? phase : null
			});
		};
		if (old) one(old);
		ctx.globalAlpha = fade;
		one(day);
		ctx.globalAlpha = 1;
	}
	/** Goes along the road to the chosen length, and shows another land on the way. */
	function move(day: Ready, old: Ready | null = null) {
		cancelAnimationFrame(step);
		const goal = LIBRARY.xOf(day.now, share(minutes));
		if (spot === null || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			spot = goal;
			return draw(day, null);
		}
		if (spot === goal && !old) return draw(day, null);
		const [from, start] = [spot, performance.now()];
		const time = old ? FADE_MS : Math.min(420, Math.max(120, Math.abs(goal - from) * 5));
		/** Paints one frame and asks for the next. */
		const next = (at: number) => {
			const part = Math.min(1, Math.max(0, (at - start) / time));
			const before = spot!;
			spot = from + (goal - from) * (1 - (1 - part) ** 2);
			turned += (spot - before) / (day.now.view.k * 210);
			if (part >= 1) return draw(day, null);
			draw(day, turned, old, old ? part : 1);
			step = requestAnimationFrame(next);
		};
		step = requestAnimationFrame(next);
	}
	/** Asks for everything a land needs, and shows it when it is there. */
	async function prepare(now: LibraryStage, name: string) {
		try {
			const [layers, picture, moves] = await Promise.all([
				landOf(now, name),
				you.still(now.figure, who),
				you.moves(now.figure, who)
			]);
			if (!open || name !== wanted) return;
			const old = shown;
			const ready = { now, name, layers, picture, moves };
			shown = ready;
			const { w, h } = now.view;
			// The same page with another effort: the land changes around you.
			const same =
				old?.now.view.w === w && old.now.view.h === h && old.now.edge === now.edge && old !== null;
			if (!same) spot = null;
			move(ready, same ? old : null);
		} catch {
			// Without the painting the colors of the land stay, and everything still works.
		}
	}
	/** The name of the land that the page waits for. */
	let wanted = '';
	$effect(() => {
		if (!stage) return;
		const now = stage;
		const name = JSON.stringify([who, now.figure, now.scene]);
		if (name === wanted) return;
		wanted = name;
		untrack(() => void prepare(now, name));
	});
	$effect(() => {
		void minutes;
		untrack(() => shown && move(shown));
	});

	/** One bar for each length: the higher, the more workouts there are. */
	const bars = $derived.by(() => {
		if (!stage || !counts.length) return [];
		const most = Math.max(...counts, 1);
		const width = (stage.view.w - stage.edge * 2) / 32 - 3;
		return counts.map((count, i) => {
			const height = count ? 4 + 56 * Math.sqrt(count / most) : 0;
			return {
				x: LIBRARY.xOf(stage, i / 32) - width / 2,
				y: 60 - height,
				width,
				height,
				near: Math.abs(i - (minutes - FROM) / 5) <= 1
			};
		});
	});

	/** Measure the block and work out how much of it is land. */
	function measure() {
		const { width, top: from } = ask.getBoundingClientRect();
		const next = {
			w: Math.round(width),
			h: Math.round(tape.getBoundingClientRect().top - from + 6),
			words: Math.round(number.getBoundingClientRect().bottom - from),
			// More than two pixels for one of the page cannot be seen, and costs a phone dearly.
			q: Math.min(2, Math.max(1, devicePixelRatio || 1))
		};
		// Only a real change of size draws again, not the first report of the observer.
		if (next.w && JSON.stringify(next) !== JSON.stringify(box)) box = next;
	}
	onMount(() => {
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(ask);
		void document.fonts?.ready.then(() => {
			measure();
			// The words on the stones wait for the letters of the app.
			if (shown && !step) draw(shown, null);
		});
		return () => observer.disconnect();
	});
</script>

<section
	class="ask"
	bind:this={ask}
	aria-label={m.time_and_effort}
	style:--scene-ink={look?.ink}
	style:--scene-sky={look?.sky}
	style:--scene-foot={look?.floor}
	style:--edge="{stage?.edge ?? 42}px"
>
	<canvas
		bind:this={canvas}
		class={{ there: !!shown }}
		aria-hidden="true"
		style:height={box ? `${box.h + 24}px` : null}
	></canvas>
	<div class="top">{@render top()}</div>
	<label class="big" for="time" bind:this={number}>
		{#each bigLength(minutes) as part, i (i)}{#if part.unit}<small>{part.text}</small>{:else}<span>
					{part.text}
				</span>{/if}{/each}
	</label>
	<div class="climb"></div>
	<div class="bars" bind:this={tape}>
		{#if stage}
			<svg viewBox="0 0 {stage.view.w} 60" preserveAspectRatio="none" aria-hidden="true">
				{#each bars as bar, i (i)}
					<rect
						class={{ near: bar.near }}
						x={bar.x}
						y={bar.y}
						width={bar.width}
						height={bar.height}
						rx="2"
					/>
				{/each}
			</svg>
		{/if}
	</div>
	<input
		id="time"
		type="range"
		min={FROM}
		max={TO}
		step="5"
		bind:value={minutes}
		aria-label={m.how_long}
		aria-valuetext={minutes >= TO ? m.three_hours_or_more : hours(minutes)}
		style:height={box ? `${box.h + 18 - SLIDER_TOP}px` : null}
	/>
	<span
		class="handle"
		aria-hidden="true"
		style:transform={stage && box
			? `translate(${LIBRARY.xOf(stage, share(minutes))}px, ${box.h - 4}px)`
			: null}
	>
		<svg viewBox="0 0 7 12" width="9" height="15"><path d="M6 1 1 6l5 5" /></svg>
		<svg viewBox="0 0 7 12" width="9" height="15"><path d="m1 1 5 5-5 5" /></svg>
	</span>
	<div class="feel" role="group" aria-label={m.how_hard} bind:clientWidth={row}>
		{#each FEELS as { id } (id)}
			{const land = $derived(LIBRARY.place(sport, id))}
			<button
				type="button"
				aria-pressed={feel === id}
				style:--own={LIBRARY.floorOf(land)}
				onclick={() => (feel = id)}
			>
				<span class="view">
					{#if wide}
						<Mini
							place={land}
							steps={[[1, WORK[id]]]}
							w={wide}
							h={Math.round(wide * 0.8)}
							red={stage?.water && id === 'all-out'}
							class="pick"
						/>
					{/if}
				</span>
				<span>{effortName(id)}</span>
			</button>
		{/each}
	</div>
</section>

<style>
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
		/* The colors of the land, until it is painted. */
		background: linear-gradient(var(--scene-sky) 30%, var(--scene-foot) 60%);
		color: var(--scene-ink);
	}
	.ask:has(> .there) {
		background: var(--scene-foot);
	}
	.ask > * {
		position: relative;
	}
	.ask > canvas {
		position: absolute;
		inset: 0 0 auto;
		display: block;
		width: 100%;
		opacity: 0;
	}
	.ask > .there {
		opacity: 1;
	}
	.top {
		display: flex;
		align-items: flex-start;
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
		font-size: clamp(3.75rem, 17vw, 4.5rem);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	.big small {
		margin-right: 0.2em;
		font-size: 0.45em;
		font-weight: 750;
		letter-spacing: -0.02em;
	}
	/* The room for the land below the words. */
	.climb {
		flex: 1 0 clamp(190px, 30dvh, 300px);
	}
	.bars {
		height: 54px;
		margin-bottom: 0.75rem;
	}
	.bars svg {
		position: absolute;
		inset: 0 calc(var(--pad) * -1);
		width: calc(100% + var(--pad) * 2);
		height: 100%;
	}
	rect {
		fill: var(--poster-paper);
		fill-opacity: 0.3;
	}
	.near {
		fill-opacity: 1;
	}
	/* The slider lies over the whole land. */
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
	/* Its thumb is as wide as the room at the ends of the road, so it is always where you are. */
	.ask input::-webkit-slider-thumb {
		appearance: none;
		width: calc(var(--edge) * 2);
		height: 100%;
		margin: 0;
		border: 0;
		background: transparent;
	}
	.ask input::-moz-range-thumb {
		width: calc(var(--edge) * 2);
		height: 100%;
		border: 0;
		background: transparent;
	}
	.ask input:focus-visible {
		outline: none;
	}
	/* The handle under you, half over the bars. */
	.ask > .handle {
		position: absolute;
		top: -18px;
		left: -31px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 14px;
		width: 62px;
		height: 36px;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		box-shadow: 0 3px 10px var(--color-lift);
		pointer-events: none;
		will-change: transform;
	}
	.handle > svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	input:focus-visible + .handle {
		outline: 3px solid var(--poster-paper);
		outline-offset: 3px;
	}
	.feel {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 9px;
	}
	.feel button {
		display: block;
		padding: 0;
		border-radius: 16px;
		overflow: hidden;
		background: var(--own);
		color: var(--poster-paper);
		/* The longest word, the Dutch for Medium, fits a quarter of the narrowest phone. */
		font-size: clamp(0.8125rem, 3.85vw, 1rem);
		font-weight: 700;
		text-align: center;
	}
	.feel span {
		display: block;
		padding: 0.2rem 0 0.4rem;
	}
	.feel .view {
		position: relative;
		aspect-ratio: 1 / 0.62;
		padding: 0;
		overflow: hidden;
	}
	/* A bit wider than the button, and the foot of the picture on the foot of the view. */
	.feel :global(.pick) {
		position: absolute;
		left: 50%;
		bottom: 0;
		translate: -50% 0;
	}
	.feel [aria-pressed='true'] {
		box-shadow:
			0 0 0 3px var(--scene-foot),
			0 0 0 6px var(--poster-paper);
	}
	/* On a phone the list's white box reaches 1.6rem over this block's foot, so the padding keeps a
	 * small gap under the buttons. */
	@media (max-width: 479px) {
		.ask {
			padding-bottom: 2.25rem;
		}
	}
	/* A low page keeps the workout in sight. */
	@media (max-height: 700px) {
		.big {
			font-size: 3.25rem;
		}
		.climb {
			flex-basis: 170px;
		}
		.bars {
			height: 36px;
			margin-bottom: 0.6rem;
		}
		.feel .view {
			aspect-ratio: 1 / 0.45;
		}
	}
	@media (min-width: 1000px) {
		/* As high as the screen, and it stays there while the list beside it scrolls. */
		.ask {
			position: sticky;
			top: 0;
			align-self: start;
			min-height: 100dvh;
			padding: 1.75rem var(--pad) 1.5rem;
		}
		.big {
			margin-top: 0.75rem;
			font-size: 6rem;
		}
		.bars {
			height: 70px;
			margin-bottom: 1rem;
		}
		.feel {
			gap: 12px;
		}
		/* Wide buttons get no higher pictures. */
		.feel .view {
			height: 5.5rem;
			aspect-ratio: auto;
		}
	}
</style>
