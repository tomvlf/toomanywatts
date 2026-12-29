<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The frame of Home: one picture that fills the page, and a card over its foot. On a wide page the card is a
panel beside the picture. The picture is told where the card starts, so nothing is hidden behind it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		picture,
		panel
	}: {
		/** The picture; it gets the top of the card in pixels, and whether the page is wide. */
		picture: Snippet<[foot: number, wide: boolean]>;
		/** The week, the buttons and the rows. */
		panel: Snippet;
	} = $props();

	/** 43.25rem at the browser's own text size, the width the style below uses. */
	const WIDE_REM = 43.25;
	/** The width of the page, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels: the page, or more when the window is low. */
	let h = $state(0);
	/** The height of the card, in pixels. */
	let high = $state(0);
	/** The room under the card, in pixels. */
	let under = $state(0);
	/** The card on the page. */
	let card = $state<HTMLElement>();
	/** Whether there is room for the panel beside the picture. */
	const wide = $derived(
		w >= WIDE_REM * parseFloat(getComputedStyle(document.documentElement).fontSize)
	);
	$effect(() => {
		// The compact steps below change the card's bottom with its height, so follow both.
		void h;
		void high;
		if (card) under = parseFloat(getComputedStyle(card).bottom) || 0;
	});
</script>

<div class="home" bind:clientWidth={w}>
	<div class="room" bind:clientHeight={h}>
		{#if h && high}{@render picture(h - high - under, wide)}{/if}
		<section class="card" bind:this={card} bind:offsetHeight={high}>{@render panel()}</section>
	</div>
</div>

<style>
	.home {
		container: home / size;
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		/* The page never scrolls: a short window shrinks the picture first (DESIGN.md rule 4). */
		overflow: hidden;
	}
	/* The room is exactly the height the page has, however low the window is. */
	.room {
		position: relative;
		height: 100%;
		overflow: hidden;
	}
	.card {
		position: absolute;
		inset: auto 0.75rem 1.1rem;
		display: grid;
		/* One column that never grows past the card, however large the text is. */
		grid-template-columns: minmax(0, 1fr);
		gap: 0.85rem;
		padding: 1rem;
		border-radius: 26px;
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: 0 10px 30px var(--color-lift);
	}
	/* On a phone the card never grows past the room; the last resort is its own scroll. */
	@container home (max-width: 43.24rem) {
		.card {
			align-content: start;
			max-height: calc(100% - 1.1rem);
			overflow-y: auto;
		}
	}
	@container home (max-height: 43rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.7rem;
			padding: 0.85rem 1rem;
			bottom: 0.9rem;
			max-height: calc(100% - 0.9rem);
		}
	}
	@container home (max-height: 36rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.55rem;
			padding: 0.75rem 0.9rem;
			bottom: 0.6rem;
			max-height: calc(100% - 0.6rem);
		}
	}
	@container home (max-height: 30rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.45rem;
			padding: 0.6rem 0.8rem;
			bottom: 0.5rem;
			max-height: calc(100% - 0.5rem);
		}
	}
	@container home (min-width: 43.25rem) {
		.card {
			inset: 0 0 0 auto;
			box-sizing: border-box;
			width: 25rem;
			align-content: center;
			gap: 1.75rem;
			padding: 2rem;
			border-radius: 0;
			box-shadow: none;
			overflow-y: auto;
		}
	}
</style>
