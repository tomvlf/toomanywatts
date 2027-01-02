<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One record on the start shelf: the turntable under it, the record itself, the label with you in its
world and the arm over it, and the play button. The turntable and the label are paintings of
src/lib/ui/art/turntable.js, made by a worker for this picture's own box, so they lie exactly on the
app's RecordDisc; the record stays the app's own. Until they are there the record can be started
already. The button keeps its size in CSS and is scaled down to the one the label leaves room for.
-->
<script lang="ts">
	import type { Person } from '$lib/ui/art/figure-files';
	import { paintDeck, paintLabel } from '$lib/ui/art/scenes';
	import type { ShelfPose, ShelfWorld } from '$lib/ui/art/shelf-worlds';
	import { messages } from '$lib/contexts/riding/ui/messages';
	import RecordDisc from '$lib/contexts/riding/ui/record/RecordDisc.svelte';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';
	import type { RideDisc } from '$lib/contexts/riding/ui/record/ride-pieces';

	let {
		disc,
		road = false,
		world,
		pose,
		who,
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
		/** What the label shows: mountains for a workout or a course, a room, or outside. */
		world: ShelfWorld;
		/** What you do on it. */
		pose: ShelfPose;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The name on the record; the play button's accessible name is `Start ${name}`. */
		name: string;
		/** How far the button is scaled down to the painted one. */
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
	/** The radius of the painted play button: half the button's width, times the scale. */
	const button = $derived((hitW / 2) * scale);
	/** The canvas of the turntable, and the one over the record. */
	let deck = $state<HTMLCanvasElement>();
	let label = $state<HTMLCanvasElement>();
	/** How long the size has to hold still before a painting is made again, in milliseconds. */
	const SETTLE = 120;

	/** Copies a painting to its canvas; what was there before stays until then. */
	function show(canvas: HTMLCanvasElement | undefined, paint: () => Promise<ImageBitmap>) {
		if (!canvas || !w || !h) return;
		let active = true;
		const timer = setTimeout(
			() =>
				paint().then(
					(picture) => {
						if (!active) return;
						[canvas.width, canvas.height] = [picture.width, picture.height];
						canvas.getContext('2d')!.drawImage(picture, 0, 0);
						canvas.dataset.painted = '';
					},
					// Without the painting the record lies on the plain page.
					() => undefined
				),
			canvas.dataset.painted === undefined ? 0 : SETTLE
		);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}
	/** The size of both paintings. */
	const box = $derived({ w, h, q: Math.min(2, Math.max(1, devicePixelRatio || 1)) });
	$effect(() => {
		const scene = box;
		return show(deck, () => paintDeck(scene));
	});
	$effect(() => {
		if (!button) return;
		const [scene, person] = [{ ...box, world, pose, button }, who];
		return show(label, () => paintLabel(scene, person));
	});
	/**
	 * The deck with its front reaches 22 px above and 28 px below a square box, so a picture shorter
	 * than its width plus twice that would cut it off: the whole assembly shrinks uniformly to fit, deck,
	 * record, arm and button together, so they keep lying exactly on one another.
	 */
	const fit = $derived(w > 0 && h > 0 ? Math.min(1, h / (Math.min(w, h) + 58)) : 1);
</script>

<div class="art" bind:clientWidth={w} bind:clientHeight={h}>
	<div class="fit" style:scale={fit < 1 ? fit : undefined}>
		<canvas bind:this={deck} aria-hidden="true"></canvas>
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
		<canvas bind:this={label} aria-hidden="true"></canvas>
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
	/* The paintings reach 2 rem above and below the box: TURNTABLE.SPARE, in pixels of the page. */
	canvas {
		position: absolute;
		inset: -32px 0;
		width: 100%;
		height: calc(100% + 64px);
		opacity: 0;
		pointer-events: none;
	}
	canvas:global([data-painted]) {
		opacity: 1;
	}
	@media (prefers-reduced-motion: no-preference) {
		canvas {
			transition: opacity 0.25s ease-out;
		}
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
