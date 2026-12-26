<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { PmcPoint } from '../../application/queries/progress';
	import Bottle from './Bottle.svelte';
	import {
		SCENE_TOKENS,
		bottleFill,
		bottleSize,
		fittestEnd,
		forestScene,
		formStatus,
		monthEnds,
		showNumber,
		trackScene
	} from './bottle';

	/**
	 * Form as the Athlete page's bottle, in its own scene: fuller is fresher, taller is fitter.
	 * Without any load the bottle is empty and the tile leads to the import.
	 */
	let {
		days,
		world = 'ride',
		href,
		importHref
	}: {
		/** The all-sports days, newest last; null when they could not be read. */
		days: readonly PmcPoint[] | null;
		/** Which picture is behind the bottle. */
		world?: 'ride' | 'run';
		/** Where a tap goes. */
		href: string;
		/** Where a tap goes when there are no activities yet. */
		importHref: string;
	} = $props();

	/** The newest day; null when there is none. */
	const last = $derived(days?.at(-1) ?? null);
	/** Whether there are no activities yet. */
	const empty = $derived(days !== null && !last);
	/** The form in one word. */
	const word = $derived(days ? formStatus(last).word : '--');
	/** How large the bottle is, from 0 to 1. */
	const size = $derived(bottleSize(last, days && last ? fittestEnd(monthEnds(days, last.day)) : 0));

	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** The parts of the picture behind the bottle. */
	const parts = $derived(
		w > 0 && h > 0 ? (world === 'run' ? trackScene(w, h) : forestScene(w, h)) : []
	);
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the route resolves both -->
<a class="form {world}" href={empty ? importHref : href}>
	<span class="scene" aria-hidden="true" bind:clientWidth={w} bind:clientHeight={h}>
		<svg viewBox="0 0 {w} {h}" preserveAspectRatio="none">
			{#each parts as part, i (i)}
				<path d={part.d} fill="var({SCENE_TOKENS[world][part.role]})" />
			{/each}
		</svg>
	</span>
	<b>{word}</b>
	<small>{empty ? 'Import rides' : `Form ${showNumber(last?.tsb)}`}</small>
	{#if days}
		<svg
			class="bottle"
			viewBox="0 0 120 234"
			preserveAspectRatio="xMidYMax meet"
			aria-hidden="true"
		>
			<ellipse cx="60" cy="231" rx={50 * size} ry="3.5" fill="var(--athlete-ink)" opacity=".18" />
			<g transform="translate(60 232) scale({size}) translate(-60 -232)">
				<Bottle fill={bottleFill(last)} wave clipId="home-bottle" />
			</g>
		</svg>
	{/if}
</a>

<style>
	.form {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		height: 100%;
		padding: var(--tile-pad, 0.75rem);
		border-radius: var(--tile-radius, 1.25rem);
		background: var(--athlete-hero-ride);
		color: var(--athlete-ink);
		line-height: 1.4;
		text-decoration: none;
	}
	.run {
		background: var(--athlete-hero-run);
	}
	.form:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.scene {
		position: absolute;
		z-index: -1;
		inset: 0;
	}
	.scene svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	b {
		font-size: var(--tile-title, 1.25rem);
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}
	small {
		margin-top: 0.2rem;
		font-size: var(--tile-text, 1rem);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.bottle {
		flex: 1;
		width: 100%;
		min-height: 0;
		margin: 0.5rem 0 -0.15rem;
	}
</style>
