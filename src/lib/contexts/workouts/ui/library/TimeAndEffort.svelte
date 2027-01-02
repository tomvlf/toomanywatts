<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The top of the library page, where the athlete slides along a road to choose how long and taps how
hard.
-->
<script lang="ts">
	import { hours } from '$lib/shared-kernel/format';
	import { effortName } from '$lib/shared-kernel/effort';
	import { onMount, untrack, type Snippet } from 'svelte';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { LIBRARY, type LibraryLand } from '$lib/ui/art/library.js';
	import type { WATERLIB } from '$lib/ui/art/water-library.js';
	import { waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import { paint } from '$lib/ui/poster/shapes';
	import { FEELS, type Feel } from '../../application/dto';
	import { messages } from '../messages';
	import { place, profile, sceneColors, type SceneBox } from './scenes';
	import { bigLength } from './length';

	/**
	 * How long and how hard, asked by one landscape: the road is the time slider, as steep as the
	 * effort. A real range input lies invisibly over it; the rider on the road shows where it stands.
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
		who?: 'man' | 'woman';
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The road's margin on both sides; the slider's thumb is as wide as the two together. */
	const PAD = 42;
	/** The slider starts below the page's buttons. */
	const SLIDER_TOP = 64;
	/** How long the old scene fades out when another effort is chosen, in milliseconds. */
	const FADE_MS = 450;

	/** The whole block. */
	let ask: HTMLElement;
	/** The large number. */
	let number: HTMLElement;
	/** The bars below the road. */
	let tape: HTMLElement;
	/** The size of the drawing; null until it is measured. */
	let box = $state.raw<SceneBox | null>(null);
	/** The road as it stands now; it takes the chosen effort's own shape at once. */
	let heights = $state.raw(untrack(() => profile(feel)));
	/** The scene that is fading out, with a number so each change starts its own fade. */
	let was = $state.raw<{ id: number; art: string } | null>(null);
	/** The effort that is drawn now. */
	let drawn = untrack(() => feel);
	/** Ends the fade of the old scene. */
	let fadeTimer: ReturnType<typeof setTimeout> | undefined;
	/** The water drawing, loaded only for a sport on the water. */
	let waterArt = $state<typeof WATERLIB | null>(null);
	const water = $derived(waterSport(sport) ? sport : null);
	$effect(() => {
		let active = true;
		waterArt = null;
		was = null;
		clearTimeout(fadeTimer);
		if (water)
			void waterDrawing(water, 'library').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});

	/** Where the chosen length lies between 20 and 180 minutes, from 0 to 1. */
	const share = $derived((minutes - 20) / 160);
	/** Where the road lies. */
	const placed = $derived(box && place(heights, box));
	/** The colors of this landscape. */
	const colors = $derived(sceneColors(feel));
	/** The ground below the water or road. */
	const floor = $derived.by(() => {
		if (waterSport(sport) && waterArt) return waterArt.FLOOR[sport][feel];
		return paint(colors.ground3);
	});
	/** The height of the road at a pixel x, over the whole width. */
	const roadY = $derived.by(() => {
		if (!box || !placed) return null;
		const { w } = box;
		const at = placed;
		return (x: number) => at.y((x - PAD) / (w - PAD * 2));
	});
	/** The measured land that both the ordinary and water drawings read. */
	const land = $derived.by((): LibraryLand | null => {
		if (!box || !roadY) return null;
		return {
			w: box.w,
			h: box.h,
			y: roadY,
			foot: box.foot,
			floor: 'var(--scene-foot)',
			s: box.w > 420 ? 1.46 : 1
		};
	});
	/** The whole landscape, drawn once per effort and size. */
	const scene = $derived.by(() => {
		if (!land) return null;
		if (waterSport(sport)) return waterArt?.scene(sport, feel, land) ?? null;
		return LIBRARY.scene(feel, land);
	});
	/** Where the handle and the rider stand at the chosen length. */
	const handle = $derived.by(() => {
		if (!land || !placed) return null;
		if (waterSport(sport)) return waterArt?.stand(sport, feel, land, placed.x(share)) ?? null;
		return LIBRARY.stand(feel, { w: land.w, y: land.y, s: land.s }, placed.x(share));
	});
	/** The rider, drawn once per effort; only its transform moves while dragging. */
	const riderArt = $derived.by(() => {
		if (waterSport(sport)) return waterArt?.rider(sport, feel, who) ?? '';
		return LIBRARY.rider(feel, who);
	});
	/** The water that lies over the swimmer, still while the swimmer moves. */
	const over = $derived.by(() => {
		if (!land || !waterSport(sport)) return '';
		return waterArt?.over(sport, feel, land) ?? '';
	});
	/** The handle's place on the road or water. */
	const chip = $derived(
		handle && roadY
			? `translate(${handle.x}px, ${(handle.y ?? roadY(handle.x)) + (waterSport(sport) ? 30 : 24) * (land?.s ?? 1)}px)`
			: null
	);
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

	/** The small scenes on the effort buttons, drawn once per sport and kept. */
	const buttonScenes: Partial<Record<string, string>> = {};
	/** The small scene on an effort's button. */
	function buttonScene(id: Feel): string {
		const key = `${sport}:${id}`;
		let found = buttonScenes[key];
		if (!found) {
			const w = 96;
			const h = 92;
			const small: SceneBox = {
				w,
				h,
				u: 0.42,
				far: h * 0.42,
				pad: 0,
				low: h * 0.62,
				rise: h * (id === 'all-out' ? 0.34 : 0.4),
				foot: h * 0.62,
				thin: true
			};
			const at = place(profile(id), small);
			const floor =
				waterSport(sport) && waterArt ? waterArt.FLOOR[sport][id] : paint(sceneColors(id).ground3);
			const land: LibraryLand = {
				w,
				h,
				y: (x) => at.y(x / w),
				foot: small.foot,
				floor,
				s: 0.42,
				small: true
			};
			found = waterSport(sport) ? waterArt?.scene(sport, id, land) : LIBRARY.scene(id, land);
			if (!found) return '';
			buttonScenes[key] = found;
		}
		return found;
	}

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

	/** Another effort: the old scene fades out over the new one, which stands still. */
	function choose(next: Feel) {
		if (next === feel) return;
		const old = scene;
		const id = (was?.id ?? 0) + 1;
		drawn = next;
		feel = next;
		heights = profile(next);
		clearTimeout(fadeTimer);
		if (!old || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			was = null;
			return;
		}
		was = { id, art: old };
		fadeTimer = setTimeout(() => {
			if (was?.id === id) was = null;
		}, FADE_MS);
	}
	// A choice made elsewhere, such as the one Back restores, shows its own road at once.
	$effect(() => {
		if (feel === drawn) return;
		drawn = feel;
		clearTimeout(fadeTimer);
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
			clearTimeout(fadeTimer);
		};
	});
</script>

<section
	class="ask"
	bind:this={ask}
	aria-label={m.time_and_effort}
	style:--scene-ink={paint(colors.ink)}
	style:--scene-foot={floor}
>
	{#if box && scene}
		<Drawing art={scene} box={[0, 0, box.w, box.h]} class="scene" />
		{#key was?.id}
			{#if was}
				<Drawing art={was.art} box={[0, 0, box.w, box.h]} class="was" />
			{/if}
		{/key}
		{#if handle}
			<Drawing art={riderArt} box={[0, 0, box.w, box.h]} move={handle.move} class="who" />
		{/if}
		{#if over}
			<Drawing art={over} box={[0, 0, box.w, box.h]} class="over" />
		{/if}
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
		aria-label={m.how_long}
		aria-valuetext={minutes >= 180 ? m.three_hours_or_more : hours(minutes)}
		style:height={box ? `${box.foot + 6 - SLIDER_TOP}px` : null}
	/>
	<span class="rider" aria-hidden="true" style:transform={chip}>
		<svg viewBox="0 0 7 12" width="7" height="12"><path d="M6 1 1 6l5 5" /></svg>
		<svg viewBox="0 0 7 12" width="7" height="12"><path d="m1 1 5 5-5 5" /></svg>
	</span>
	<div class="feel" role="group" aria-label={m.how_hard}>
		{#each FEELS as { id } (id)}
			<button type="button" aria-pressed={feel === id} onclick={() => choose(id)}>
				<Drawing art={buttonScene(id)} box={[0, 0, 96, 92]} fit="xMidYMax slice" class="pick" />
				<span>{effortName(id)}</span>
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
	/* The drawings lie over the whole block; only their transforms move. */
	.ask > :global(.scene),
	.ask > :global(.was),
	.ask > :global(.who),
	.ask > :global(.over) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.ask > :global(.was) {
		animation: fade 0.45s ease-out forwards;
	}
	@keyframes fade {
		to {
			opacity: 0;
		}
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
	/* The handle: a small chip under the rider's wheels, with no icon in it. */
	.ask > .rider {
		position: absolute;
		top: -13px;
		left: -27px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		width: 54px;
		height: 26px;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		box-shadow: 0 0 0 3px var(--scene-foot);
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
		/* The longest word, the Dutch for Medium, fits a quarter of the narrowest phone. */
		font-size: clamp(0.8125rem, 3.85vw, 1rem);
		font-weight: 650;
	}
	.feel button :global(.pick) {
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
	/* On a smartphone the scene yields room to the workout list below it. The list's white box
	 * reaches 1.6rem over this block's foot, so the padding keeps a small gap under the buttons. */
	@media (max-width: 479px) {
		.ask {
			padding-bottom: 2rem;
		}
		.climb {
			flex-basis: 96px;
		}
		.bars {
			height: 32px;
			margin-bottom: 0.6rem;
		}
		.feel button {
			height: 64px;
		}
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
