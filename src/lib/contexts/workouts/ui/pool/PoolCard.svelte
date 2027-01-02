<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The card to read at the pool: the whole swim in large letters, one lane for every step. It records
nothing; it remembers where you are.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { tick } from 'svelte';
	import BackButton from '$lib/ui/BackButton.svelte';
	import type { HomePerson } from '$lib/ui/art/home.js';
	import { waterDrawing } from '$lib/ui/art/water-load';
	import type { WATERPOSTERS } from '$lib/ui/art/water-posters.js';
	import { messages } from '../messages';
	import PoolLane from './PoolLane.svelte';
	import type { PoolLane as Lane } from './pool-lanes';

	let {
		name,
		size,
		lanes,
		now,
		who,
		awake,
		problem = '',
		back,
		onpick,
		onawake,
		ontype,
		onclose
	}: {
		/** The name of the workout. */
		name: string;
		/** How far it is in all. */
		size: string;
		/** Every step. */
		lanes: readonly Lane[];
		/** The step that is next; the number of steps when all are done. */
		now: number;
		/** Man or woman, as chosen on the Athlete page. */
		who: HomePerson;
		/** Whether the screen is kept on. */
		awake: boolean;
		/** What went wrong, in words. */
		problem?: string;
		/** The page this one belongs to. */
		back: string;
		/** Called with the step to go to. */
		onpick: (at: number) => void;
		/** Called to keep the screen on, or to let it go off again. */
		onawake: () => void;
		/** Called to type the swim in. */
		ontype: () => void;
		/** Called to leave the page. */
		onclose: () => void;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** Whether every step is done. */
	const finished = $derived(now >= lanes.length);
	/** The row of buttons under the lanes. */
	let footer = $state<HTMLElement>();
	/** The drawings of the pool. */
	let art = $state.raw<typeof WATERPOSTERS | null>(null);
	$effect(() => {
		void waterDrawing('swim', 'posters').then((loaded) => (art = loaded));
	});

	/** Goes to the next step; after the last one the focus moves to the button that took its place. */
	async function next() {
		onpick(now + 1);
		await tick();
		if (finished) footer?.querySelector('button')?.focus({ preventScroll: true });
	}
</script>

<section class="pool-card">
	<header>
		<BackButton href={back} />
		<div>
			<h1>{name}</h1>
			<p>{size}</p>
		</div>
		<button
			type="button"
			class="round"
			aria-pressed={awake}
			aria-label={m.keep_screen_on}
			onclick={onawake}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path
					d="M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 1 0 0-9zM12 2v1.600M12 20.400V22M2 12h1.600M20.400 12H22M5 5l1.100 1.100M17.900 17.900 19 19M19 5l-1.100 1.100M6.100 17.900 5 19"
				/>
			</svg>
		</button>
	</header>
	{#if problem}<p role="alert">{phrase(problem)}</p>{/if}
	<ol>
		{#each lanes as lane, at (at)}
			<PoolLane {lane} {at} {now} {who} {art} {onpick} />
		{/each}
	</ol>
	<footer bind:this={footer}>
		{#if finished}
			<button type="button" class="go" onclick={ontype}>{m.type_it_in}</button>
			<button type="button" class="go quiet" onclick={onclose}>{m.close}</button>
		{:else}
			<button type="button" class="go" onclick={next}>{m.next}</button>
			<button type="button" class="go quiet" onclick={ontype}>{m.type_it_in}</button>
		{/if}
	</footer>
</section>

<style>
	.pool-card {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		margin-inline: 0;
		background: var(--color-surface);
		color: var(--color-text);
		font-variant-numeric: tabular-nums;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: max(0.75rem, env(safe-area-inset-top)) clamp(1rem, 4vw, 2.5rem) 0.75rem;
	}
	header div {
		flex: 1;
		min-width: 0;
	}
	h1,
	header p,
	ol {
		margin: 0;
		padding: 0;
	}
	h1 {
		font-size: 1.75rem;
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}
	header :global(.back) {
		width: 48px;
		height: 48px;
		margin: 0;
		background: var(--color-surface-sunken);
		box-shadow: none;
	}
	.round {
		display: grid;
		place-items: center;
		flex: none;
		width: 48px;
		height: 48px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.round:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.round[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.round svg {
		width: 24px;
		height: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	[role='alert'] {
		margin: 0;
		padding: 0 clamp(1rem, 4vw, 2.5rem) 0.75rem;
	}
	ol {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		background: var(--pool-deep);
		list-style: none;
		overflow: auto;
	}
	footer {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		padding: 0.75rem clamp(1rem, 4vw, 2.5rem) max(0.75rem, env(safe-area-inset-bottom));
	}
	footer .go {
		min-height: 58px;
		font-size: 1.25rem;
	}
</style>
