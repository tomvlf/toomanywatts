<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One record on the start shelf: the turntable under it, the record itself, the label with its world
and the arm over it, and the play button. The deck and the arm are TRAIN of src/lib/ui/art, drawn
for this picture's own box, so they lie exactly on the app's RecordDisc; the record stays the app's
own. The button keeps its size in CSS and is scaled down to the drawn button, whose radius is half
the button's width times the scale.
-->
<script lang="ts">
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { TRAIN, type TrainWorld } from '$lib/ui/art/train.js';
	import { messages } from '$lib/contexts/riding/ui/messages';
	import RecordDisc from '$lib/contexts/riding/ui/record/RecordDisc.svelte';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';
	import type { RideDisc } from '$lib/contexts/riding/ui/record/ride-pieces';

	let {
		disc,
		road = false,
		world,
		name,
		scale,
		disabled = false,
		onplay,
		onkeydown
	}: {
		/** The disc drawn at rest; null draws the plain vinyl. */
		disc: RideDisc | null;
		/** A course disc's tones are the road's steepness, not the power zones. */
		road?: boolean;
		/** What the label shows: hills for a workout or a course, a room, or outside; null while it is read. */
		world: TrainWorld | null;
		/** The name on the record; the play button's accessible name is `Start ${name}`. */
		name: string;
		/** How far the button is scaled down to the drawn one: .8 on a phone, .66 on a wide screen. */
		scale: number;
		/** True while a start is busy or the record cannot start. */
		disabled?: boolean;
		/** Starts this record. */
		onplay: () => void;
		/** Arrow keys move between the play buttons. */
		onkeydown: (event: KeyboardEvent) => void;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The empty record: vinyl only. */
	const EMPTY: RideDisc = { pieces: [], total: 3600, at: null };

	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** The play button's own width; the drawn button matches its scaled size. */
	let hitW = $state(0);
	/** The radius of the drawn play button: half the button's width, times the scale. */
	const button = $derived((hitW / 2) * scale);
	/** The turntable under the record. */
	const deck = $derived(w > 0 && h > 0 ? TRAIN.deck(w, h) : null);
	/** The light, the label with its world and the arm over the record. */
	const arm = $derived(
		world && w > 0 && h > 0 && button > 0 ? TRAIN.arm({ w, h, world, button }) : null
	);
	/**
	 * The deck reaches 22 px above and 20 px below the record's middle, so a picture shorter than
	 * its width plus 44 px would cut it off: the whole assembly shrinks uniformly to fit, deck,
	 * record, arm and button together, so they keep lying exactly on one another.
	 */
	const fit = $derived(w > 0 && h > 0 ? Math.min(1, h / (Math.min(w, h) + 44)) : 1);
</script>

<div class="art" bind:clientWidth={w} bind:clientHeight={h}>
	<div class="fit" style:scale={fit < 1 ? fit : undefined}>
		{#if deck}
			<Drawing art={deck} box={[0, 0, w, h]} class="fill" />
		{/if}
		<RecordDisc
			disc={disc ?? EMPTY}
			{road}
			ring={false}
			reading={null}
			label={{ value: '', sub: '' }}
			history={[]}
			count={0}
			flush
		/>
		{#if arm}
			<Drawing art={arm} box={[0, 0, w, h]} class="fill" />
		{/if}
		<button
			type="button"
			class="hit"
			style:scale
			aria-label={m.start_named(name)}
			{disabled}
			onclick={onplay}
			{onkeydown}
			bind:clientWidth={hitW}
		>
			<Icon name="play" size={48} />
		</button>
	</div>
</div>

<style>
	.art {
		position: relative;
		min-height: 0;
	}
	.fit {
		position: absolute;
		inset: 0;
	}
	.fit > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.hit {
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		/* Large text must not let the button cover the name below the disc. */
		width: min(6.5rem, max(104px, 20cqh));
		aspect-ratio: 1;
		margin-top: 0.375rem;
		padding: 0;
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 50%;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		cursor: pointer;
	}
	.hit:active:not(:disabled) {
		background: color-mix(in srgb, var(--color-record-ink) 55%, var(--color-record-muted));
	}
	.hit:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.hit:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 3px;
	}
	@container start (min-width: 900px) {
		.hit {
			width: 8.25rem;
		}
	}
	/* A phone on its side: a small button beside the sensors. */
	@container start (max-height: 480px) {
		.hit {
			width: 3.75rem;
			height: 3.75rem;
		}
		.hit :global(svg) {
			width: 2rem;
			height: 2rem;
		}
	}
</style>
