<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Person } from '$lib/ui/art/figure-files';
	import { paintCard } from '$lib/ui/art/scenes';
	import { paint } from '$lib/ui/poster/shapes';
	import { POSTERS, tone, type PosterId } from './poster';

	/** A goal as its poster: a button in the plan setup, a link to the coach on Home. */
	let {
		art,
		name,
		note = '',
		href,
		pressed,
		disabled = false,
		transition = null,
		who,
		onclick
	}: {
		/** The poster to draw. */
		art: PosterId;
		/** The name of the goal. */
		name: string;
		/** The line under the name: the goal's size, or how far it is. */
		note?: string;
		/** The page it opens; without one it is a button. */
		href?: string;
		/** Whether this goal is chosen. */
		pressed?: boolean;
		/** Whether the button is off. */
		disabled?: boolean;
		/** The name that lets the poster grow into the picture; null without that movement. */
		transition?: string | null;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** Called when the button is pressed. */
		onclick?: () => void;
	} = $props();

	/** The tile's width and height in pixels; 0 until it is measured. */
	let w = $state(0);
	let h = $state(0);
	/** The canvas in the tile. */
	let canvas = $state<HTMLCanvasElement>();
	/** The name and the note on it. */
	let named = $state<HTMLElement>();
	let noted = $state<HTMLElement>();

	/** The colors of this poster. */
	const look = $derived(
		`--own-sky:${paint(tone(art, 'sky'))};--own-ink:${paint(tone(art, 'ink'))}`
	);

	$effect(() => {
		const target = canvas;
		if (!target || !w || !h) return;
		let active = true;
		// The picture leaves room for the words; a small tile hides its note.
		const title = Math.max(
			...[named, noted].map((line) => (line ? line.offsetTop + line.offsetHeight : 0))
		);
		const q = Math.min(2, Math.max(1, devicePixelRatio || 1));
		paintCard({ goal: POSTERS[art].palette, w, h, q, title }, who).then(
			(picture) => {
				if (!active) return;
				[target.width, target.height] = [picture.width, picture.height];
				target.getContext('2d')!.drawImage(picture, 0, 0);
			},
			// Without the painting the color of the sky stays.
			() => undefined
		);
		return () => {
			active = false;
		};
	});
</script>

{#snippet picture()}
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	<b bind:this={named}>{name}</b>
	{#if note}<small bind:this={noted}>{note}</small>{/if}
{/snippet}

<!-- `poster` is a stable class: the setup restyles its tiles per step. -->
{#if href}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves it -->
	<a
		class="poster"
		{href}
		style={look}
		style:view-transition-name={transition}
		bind:clientWidth={w}
		bind:clientHeight={h}
	>
		{@render picture()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else}
	<button
		type="button"
		class="poster"
		aria-pressed={pressed}
		{disabled}
		style={look}
		style:view-transition-name={transition}
		{onclick}
		bind:clientWidth={w}
		bind:clientHeight={h}
	>
		{@render picture()}
	</button>
{/if}

<style>
	.poster {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		overflow: hidden;
		box-sizing: border-box;
		min-width: 0;
		padding: var(--tile-pad, 0.75rem);
		border: 0;
		border-radius: var(--tile-radius, 1.25rem);
		background: var(--own-sky);
		color: var(--own-ink);
		font-weight: 700;
		text-align: left;
		text-decoration: none;
	}
	/* The painting fills the tile exactly; it was made for this box. */
	canvas {
		position: absolute;
		z-index: -1;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.poster b {
		font-size: var(--tile-title, 1.25rem);
		letter-spacing: -0.03em;
		line-height: 1.05;
		text-wrap: balance;
	}
	.poster small {
		margin-top: 0.2rem;
		font-size: var(--tile-text, 1rem);
		font-weight: 500;
	}
</style>
