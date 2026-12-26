<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The large tile that says what to do today.
-->
<script lang="ts">
	import { paint } from '$lib/ui/poster/shapes';
	import type { Feel } from '../../application/dto';
	import EffortScene from './EffortScene.svelte';
	import { sceneColors, type WordsBox } from './scenes';

	/**
	 * Today in the Library's landscape for its effort: a few words in the sky, the one button on
	 * the darkest ground. The landscape starts where the words end, whatever they say.
	 */
	let {
		kicker,
		title,
		line = '',
		warning = null,
		feel,
		road = true,
		wide = false,
		main = null,
		quiet = null
	}: {
		/** The page's heading: the moment, not the page's name. */
		kicker: string;
		/** What today asks, in large letters. */
		title: string;
		/** One more line below it. */
		line?: string;
		/** Something to watch out for; null when there is nothing. */
		warning?: string | null;
		/** The effort, which decides the landscape. */
		feel: Feel;
		/** Whether there is a road; a rest day has none. */
		road?: boolean;
		/** Whether the tile is wide. */
		wide?: boolean;
		/** The main button; null when there is none. */
		main?: Readonly<{ label: string; play?: boolean; go: () => void }> | null;
		/** A less striking button; null when there is none. */
		quiet?: Readonly<{ label: string; go: () => void }> | null;
	} = $props();

	/** The tile. */
	let tile = $state<HTMLElement>();
	/** The words. */
	let words = $state<HTMLElement>();
	/** The buttons. */
	let act = $state<HTMLElement>();
	/** Where the words end and the buttons begin; null until it is measured. */
	let box = $state.raw<WordsBox | null>(null);

	/** Measure the words and the buttons, so the landscape stays clear of them. */
	function measure() {
		if (!tile || !words || !act) return;
		// The words' own lines, not the block they stand in.
		const lines = document.createRange();
		lines.selectNodeContents(words);
		const reach = Math.max(
			0,
			...[...lines.getClientRects()].filter(({ height }) => height).map(({ right }) => right)
		);
		box = {
			w: tile.clientWidth,
			h: tile.clientHeight,
			top: words.offsetTop + words.offsetHeight,
			right: reach - tile.getBoundingClientRect().left,
			foot: act.offsetHeight ? act.offsetTop : tile.clientHeight,
			wide
		};
	}
	// The words, the buttons and the tile each change size on their own.
	$effect(() => {
		void wide;
		const observer = new ResizeObserver(measure);
		for (const part of [tile, words, act]) if (part) observer.observe(part);
		return () => observer.disconnect();
	});
	/** The colors of this landscape. */
	const colors = $derived(sceneColors(feel));
</script>

<section
	class="today"
	class:wide
	aria-label="Today"
	bind:this={tile}
	style:--sky={paint(colors.sky)}
	style:--ink={paint(colors.ink)}
	style:--ground={paint(colors.ground3)}
>
	{#if box}<EffortScene {feel} {box} {road} />{/if}
	<div class="words" bind:this={words}>
		<h1>{kicker}</h1>
		<h2>{title}</h2>
		{#if line}<p>{line}</p>{/if}
		{#if warning}
			<p class="care">
				<svg
					viewBox="0 0 24 24"
					width="20"
					height="20"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M12 4 2.5 20h19zM12 10v4M12 17v.01" />
				</svg>
				{warning}
			</p>
		{/if}
	</div>
	<div class="act" bind:this={act}>
		{#if main}
			<button type="button" class="go on-art" onclick={main.go}>
				{#if main.play}
					<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
						<path d="M7 4.5v15l12-7.5z" />
					</svg>
				{/if}
				{main.label}
			</button>
		{/if}
		{#if quiet}
			<button type="button" class="go second" onclick={quiet.go}>{quiet.label}</button>
		{/if}
	</div>
</section>

<style>
	.today {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: var(--today-pad, 1rem);
		border-radius: var(--tile-radius, 1.25rem);
		/* The landscape's own top and bottom, so the rounded corners show no other color. */
		background: linear-gradient(var(--sky) 50%, var(--ground) 50%);
		color: var(--ink);
		line-height: 1.4;
	}
	h1 {
		margin: 0;
		font-size: var(--today-kicker, 1.125rem);
		font-weight: 600;
		line-height: 1.4;
		letter-spacing: 0;
	}
	h2 {
		margin: 0.35rem 0 0;
		font-size: var(--today-title, 2.625rem);
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
		text-wrap: balance;
	}
	p {
		margin: 0.4rem 0 0;
		font-size: var(--today-text, 1.0625rem);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.care {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-weight: 650;
	}
	.care svg {
		flex: none;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: auto;
	}
	/* The least room the landscape gets between the words and the buttons. */
	.words {
		margin-bottom: var(--today-land, 3rem);
	}
	.go {
		flex: 1;
		min-height: var(--today-button, 54px);
	}
	.second {
		flex: none;
		background: var(--ground);
		color: var(--poster-paper);
		box-shadow: inset 0 0 0 2px var(--poster-paper);
	}
	button:focus-visible {
		outline: 3px solid var(--poster-paper);
		outline-offset: 3px;
	}
	.wide .go:not(.second) {
		flex: 0 1 14rem;
	}
</style>
