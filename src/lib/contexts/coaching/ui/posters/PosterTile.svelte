<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { paint } from '$lib/ui/poster/shapes';
	import { drawPoster } from './land';
	import { tone, type PosterId } from './poster';

	/** A goal as its poster: a button in the plan setup, a link to the coach on Home. */
	let {
		art,
		name,
		note = '',
		href,
		pressed,
		disabled = false,
		transition = null,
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
		/** Called when the button is pressed. */
		onclick?: () => void;
	} = $props();

	/** The tile's width and height in pixels; 0 until it is measured. */
	let w = $state(0);
	let h = $state(0);
	/** The drawing, as text; empty until it is made. */
	let drawn = $state('');

	/** The colors of this poster. */
	const look = $derived(
		`--own-sky:${paint(tone(art, 'sky'))};--own-ink:${paint(tone(art, 'ink'))}`
	);

	// Posters at once are heavy, so each tile draws in its own task, after it is measured.
	$effect(() => {
		if (!w || !h) return;
		let active = true;
		drawn = '';
		const timer = setTimeout(() => {
			void drawPoster(art, w, h).then(
				(text) => {
					if (active) drawn = text;
				},
				() => {
					if (active) drawn = '';
				}
			);
		}, 0);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});
</script>

{#snippet picture()}
	{#if drawn && w && h}
		<Drawing art={drawn} box={[0, 0, w, h]} class="fill" />
	{/if}
	<b>{name}</b>
	{#if note}<small>{note}</small>{/if}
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
	/* The drawing fills the tile exactly; it was made for this box. */
	.poster :global(.fill) {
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
