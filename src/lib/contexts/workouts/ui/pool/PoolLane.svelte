<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One lane of the pool page: a step of the swim on its own water. You swim in the lane that is next: you
come in with a few strokes and then wait there. A tap goes to that step.
-->
<script lang="ts">
	import type { Person } from '$lib/ui/art/figure-files';
	import { paintLane } from '$lib/ui/art/scenes';
	import type { sidePictures } from '$lib/ui/art/side-pictures';
	import { SIDES } from '$lib/ui/art/sides.js';
	import { messages } from '../messages';
	import type { PoolLane } from './pool-lanes';

	let {
		lane,
		at,
		now,
		who,
		you,
		onpick
	}: {
		/** The words of the lane. */
		lane: PoolLane;
		/** Its place, counted from 0. */
		at: number;
		/** The lane that is next. */
		now: number;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The pictures of you; the lanes share them. */
		you: ReturnType<typeof sidePictures>;
		/** Called with the place of the lane after a tap. */
		onpick: (at: number) => void;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** The size of the lane, in pixels. */
	let w = $state(0);
	/** Its height. */
	let h = $state(0);
	/** Whether you swim here. */
	const near = $derived(at === now);
	/** Whether this step is done. */
	const done = $derived(at < now);
	/** The button, to bring it into view. */
	let button = $state<HTMLButtonElement>();
	$effect(() => {
		if (near) button?.scrollIntoView({ block: 'center' });
	});

	/** The canvas with the water, and the one with you. */
	let water = $state<HTMLCanvasElement>();
	let swimmer = $state<HTMLCanvasElement>();
	/** Canvas pixels for one pixel of the page. */
	const q = Math.min(2, Math.max(1, devicePixelRatio || 1));
	/** How much room the words take above you; on a wide page they stand beside you. */
	const words = $derived(w < 700 ? 74 : 10);
	/** The middle of the lane where you swim: between the words and the rope. */
	const line = $derived(near ? words + (h - 9 - words) / 2 : (h - 9) / 2);
	$effect(() => {
		const target = water;
		if (!target || !w || !h) return;
		let active = true;
		paintLane({ w, h, q, at, near, line }).then(
			(picture) => {
				if (active) {
					[target.width, target.height] = [picture.width, picture.height];
					target.getContext('2d')!.drawImage(picture, 0, 0);
				}
				picture.close();
			},
			// Without the painting the plain color of the water stays.
			() => undefined
		);
		return () => {
			active = false;
		};
	});

	/** How long you take to come into a lane, in milliseconds, and how many strokes that is. */
	const COMES = 1700;
	const STROKES = 1.5;
	$effect(() => {
		const target = swimmer;
		if (!target || !w || !h) return;
		const ctx = target.getContext('2d')!;
		[target.width, target.height] = [Math.round(w * q), Math.round(h * q)];
		// Pixels of the page for one cm: you have room beside and below the words.
		const k = Math.min(1.7, (w * 0.56) / 262, (h - 9 - words) / 130);
		/** Every second lane you swim back. */
		const way = at % 2 ? -1 : 1;
		let frame = 0;
		let active = true;
		/** Draws you, `left` of the way into the lane to go. */
		const draw = (picture: ImageBitmap, left: number, phase: number | null) => {
			ctx.setTransform(q, 0, 0, q, 0, 0);
			ctx.clearRect(0, 0, w, h);
			ctx.translate(w * (way > 0 ? 0.72 : 0.6) - way * left * w, line);
			ctx.scale(k * way, k);
			SIDES.wake(ctx, phase ?? 0);
			SIDES.draw(ctx, 'above', picture, phase);
		};
		void Promise.all([you.still('above', who), you.moves('above', who)]).then(([still, moves]) => {
			if (!active || !still) return;
			if (!moves || matchMedia('(prefers-reduced-motion: reduce)').matches)
				return draw(still, 0, null);
			const start = performance.now();
			/** One moment of the way in. */
			const step = (now: number) => {
				const t = Math.min(1, Math.max(0, (now - start) / COMES));
				if (t === 1) return draw(still, 0, null);
				draw(moves, (1 - t) ** 2, (t - 1) * STROKES);
				frame = requestAnimationFrame(step);
			};
			frame = requestAnimationFrame(step);
		});
		return () => {
			active = false;
			cancelAnimationFrame(frame);
		};
	});
</script>

<li class={{ near }}>
	<button
		type="button"
		bind:this={button}
		bind:clientWidth={w}
		bind:clientHeight={h}
		aria-current={near ? 'step' : undefined}
		aria-label={[lane.far, lane.pace, lane.rest, done && m.done].filter(Boolean).join(', ')}
		onclick={() => onpick(at)}
	>
		<canvas bind:this={water} aria-hidden="true"></canvas>
		{#if near}<canvas bind:this={swimmer} aria-hidden="true"></canvas>{/if}
		{#if done}
			<i>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7" /></svg>
			</i>
		{/if}
		<div>
			<b>{lane.far}</b>
			{#if near}<span>{lane.pace}</span>{/if}
		</div>
		{#if near && lane.rest}<span class="rest">{lane.rest}</span>{/if}
		{#if !near && !done}<span>{lane.pace}</span>{/if}
	</button>
</li>

<style>
	li {
		flex: 1 0 54px;
	}
	.near {
		flex: 2.6 0 150px;
	}
	button {
		display: flex;
		position: relative;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		height: 100%;
		padding: 0 clamp(1rem, 4vw, 2.5rem) 9px;
		border: 0;
		border-radius: 0;
		background: var(--pool-calm);
		color: var(--pool-ink);
		font: inherit;
		text-align: left;
		overflow: hidden;
		cursor: pointer;
	}
	button:focus-visible {
		outline: 3px solid var(--pool-ink);
		outline-offset: -5px;
		box-shadow: inset 0 0 0 2px var(--poster-paper);
	}
	.near button {
		align-items: start;
		padding-top: 0.75rem;
		background: var(--pool-water);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	button > :is(div, span, i) {
		position: relative;
	}
	b {
		font-size: clamp(1.25rem, 3.4vh, 1.75rem);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.03em;
	}
	.near b {
		display: block;
		font-size: clamp(2.5rem, 7vh, 3.75rem);
	}
	span {
		font-weight: 600;
	}
	.rest {
		margin-left: auto;
	}
	i {
		display: grid;
		place-items: center;
		flex: none;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: var(--pool-ink);
		color: var(--poster-paper);
	}
	i svg {
		width: 17px;
		height: 17px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
