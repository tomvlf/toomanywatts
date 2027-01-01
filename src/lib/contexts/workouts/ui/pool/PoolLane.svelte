<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One lane of the pool page: a step of the swim on its own water. You swim in the lane that is next. A tap
goes to that step.
-->
<script lang="ts">
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import type { HomePerson } from '$lib/ui/art/home.js';
	import type { WATERPOSTERS } from '$lib/ui/art/water-posters.js';
	import { messages } from '../messages';
	import type { PoolLane } from './pool-lanes';

	let {
		lane,
		at,
		now,
		who,
		art,
		onpick
	}: {
		/** The words of the lane. */
		lane: PoolLane;
		/** Its place, counted from 0. */
		at: number;
		/** The lane that is next. */
		now: number;
		/** Man or woman, as chosen on the Athlete page. */
		who: HomePerson;
		/** The drawings; null until they are loaded. */
		art: typeof WATERPOSTERS | null;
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
		{#if art && w && h}
			<Drawing art={art.lane(w, h, at, near ? who : null)} box={[0, 0, w, h]} class="lane-water" />
		{/if}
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
	button :global(.lane-water) {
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
	@media (prefers-reduced-motion: no-preference) {
		button :global(.you) {
			animation: swim-in 0.7s ease-out;
		}
	}
	@keyframes swim-in {
		from {
			translate: -60% 0;
		}
	}
</style>
