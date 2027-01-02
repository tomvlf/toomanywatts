<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The frame of Home: one picture that fills the page, and a card over its foot. On a wide page the card
floats in the corner. The picture is told where the card starts, so nothing is hidden behind it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		picture,
		panel
	}: {
		/**
		 * The picture; it gets the top of the card, whether the card stands beside it, the width that
		 * leaves free, and a reporter for the height of its words.
		 */
		picture: Snippet<
			[foot: number, wide: boolean, free: number, reportWords: (height: number) => void]
		>;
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
	/** The width of the card, in pixels. */
	let across = $state(0);
	/** The room under the card, in pixels; beside it is the same. */
	let under = $state(0);
	/** The height of the title and words that the phone card must not cover. */
	let words = $state(0);
	/** The card on the page. */
	let card = $state<HTMLElement>();
	/** Whether there is room for the panel beside the picture. */
	const wide = $derived(
		w >= WIDE_REM * parseFloat(getComputedStyle(document.documentElement).fontSize)
	);
	/** Keep the card below the measured words rather than guessing a percentage for every text size. */
	function reportWords(height: number) {
		words = height;
	}
	$effect(() => {
		// The compact steps below change the card's bottom with its height, so follow both.
		void h;
		void high;
		if (card) under = parseFloat(getComputedStyle(card).bottom) || 0;
	});
</script>

<div class="home" bind:clientWidth={w}>
	<div class="room" bind:clientHeight={h} style:--words-height={words ? `${words}px` : undefined}>
		{#if h && high}{@render picture(
				h - high - under,
				wide,
				wide ? w - across - under : w,
				reportWords
			)}{/if}
		<section class="card" bind:this={card} bind:offsetHeight={high} bind:offsetWidth={across}>
			{@render panel()}
		</section>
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
		box-sizing: border-box;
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
	/* On a phone the card leaves room for the picture and title; its own scroll is the last resort. */
	@container home (max-width: 43.24rem) {
		.card {
			display: flex;
			flex-direction: column;
			max-height: calc(100% - var(--words-height, 8rem) - 1.1rem);
			overflow-y: auto;
		}
	}
	@container home (max-height: 43rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.7rem;
			padding: 0.85rem 1rem;
			bottom: 0.9rem;
			max-height: calc(100% - var(--words-height, 8rem) - 0.9rem);
		}
	}
	@container home (max-height: 36rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.55rem;
			padding: 0.75rem 0.9rem;
			bottom: 0.6rem;
			max-height: calc(100% - var(--words-height, 8rem) - 0.6rem);
		}
	}
	@container home (max-height: 30rem) and (max-width: 43.24rem) {
		.card {
			gap: 0.45rem;
			padding: 0.6rem 0.8rem;
			bottom: 0.5rem;
			max-height: calc(100% - var(--words-height, 8rem) - 0.5rem);
		}
	}
	/* When the words and a usable card cannot both fit, keep the actions and let the title give way. */
	@container home (max-height: 10rem) and (max-width: 43.24rem) {
		.card {
			max-height: calc(70% - 0.5rem);
		}
	}
	/* On a wide page it floats in the corner, and the land goes on behind it. */
	@container home (min-width: 43.25rem) {
		.card {
			inset: auto 1.25rem 1.25rem auto;
			width: 25rem;
			max-height: calc(100% - 2.5rem);
			gap: 1.1rem;
			padding: 1.35rem;
			overflow-y: auto;
		}
	}
</style>
