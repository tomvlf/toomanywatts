<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The picture of Your body: the room with the round window, the figure on the scale, the cat
	// and the bottle that holds the day's form, and the dotted lead lines to the three labels. The
	// labels are the buttons that open the threshold sheets and stay HTML; the room is ATHLETE.room
	// of src/lib/ui/art and draws the lines to their boxes. The picture is decoration; everything
	// it says is in the labels.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { ATHLETE, type AthleteLabel } from '$lib/ui/art/athlete.js';
	import type { Body as Figure } from './body';
	import { figureBox, placeLabels, type LabelField, type LabelSize } from './body-layout';

	let {
		who,
		ride,
		kg,
		full,
		labels,
		wordsHeight = 0,
		onLabel
	}: {
		/** The chosen figure. */
		who: Figure;
		/** Whether the figure is dressed for a ride. */
		ride: boolean;
		/** The weight in kg; null leaves the scales' needle in the middle. */
		kg: number | null;
		/** The water in the bottle on the floor, from 0 to 1: the newest day's form. */
		full: number;
		/** The three labels' accessible name, big text, small text and optional mark; one may be absent. */
		labels: Partial<
			Record<
				LabelField,
				/** The words of one label. */
				{ name: string; big: string; small: string; mark: string | null }
			>
		>;
		/** The height of the words above the picture; the labels start below them. */
		wordsHeight?: number;
		/** Called when a label is tapped. */
		onLabel: (field: LabelField) => void;
	} = $props();

	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** The part of the page that holds the picture. */
	let host = $state<HTMLElement>();
	/** Measured label sizes; the places follow them, so long values never touch. */
	let sizes = $state<Record<LabelField, LabelSize>>({
		hr: { width: 140, height: 60 },
		main: { width: 140, height: 60 },
		kg: { width: 140, height: 60 }
	});
	$effect(() => {
		if (!host) return;
		// The labels' text and the picture's size decide the buttons' size; read them here so
		// the effect runs again when they change and measures the buttons that are then shown.
		void labels;
		void w;
		void h;
		const element = host;
		// Reads no state it writes: the measured sizes replace the defaults wholesale.
		const measure = () => {
			const next: Record<LabelField, LabelSize> = {
				hr: { width: 140, height: 60 },
				main: { width: 140, height: 60 },
				kg: { width: 140, height: 60 }
			};
			for (const button of element.querySelectorAll<HTMLElement>('button.part')) {
				const field = button.dataset.field as LabelField;
				next[field] = { width: button.offsetWidth, height: button.offsetHeight };
			}
			sizes = next;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		// A label grows when its value arrives or the webfont loads, and the picture does not
		// resize then; observe the buttons themselves so their places follow their size.
		for (const button of element.querySelectorAll<HTMLElement>('button.part')) {
			observer.observe(button);
		}
		return () => observer.disconnect();
	});

	/** Where the figure stands; null until the size is known. */
	const box = $derived(w > 0 && h > 0 ? figureBox(w, h) : null);
	/** Every label's place, whether or not its button exists. */
	const all = $derived(box ? placeLabels(w, h, sizes, wordsHeight) : []);
	/** Only the labels that exist; a sport without a heart rate sensor has no heart label. */
	const placed = $derived(all.filter((label) => labels[label.field]));
	/** The boxes the drawing runs its dotted lines to, one per label place. */
	const boxes = $derived.by(() => {
		const record = {} as Record<LabelField, AthleteLabel>;
		for (const label of all) {
			const size = sizes[label.field];
			record[label.field] = { x: label.left, y: label.top, w: size.width, h: size.height };
		}
		return record;
	});
	/** The room, drawn again only when its size, figure or numbers change. */
	const art = $derived(
		box
			? ATHLETE.room({
					w,
					h,
					floor: box.y(404),
					pane: { x: box.cx, y: box.y(190), r: box.high * 0.46 },
					who,
					run: !ride,
					kg,
					full,
					labels: boxes
				})
			: null
	);
</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h} bind:this={host}>
	{#if art}
		<Drawing {art} box={[0, 0, w, h]} class="fill" />
		<section aria-label="Training thresholds">
			{#each placed as label (label.field)}
				{@const text = labels[label.field]!}
				<button
					type="button"
					class="part"
					data-field={label.field}
					style:left="{label.left}px"
					style:top="{label.top}px"
					onclick={() => onLabel(label.field)}
				>
					<span class="visually-hidden">{text.name}</span>
					<b>
						{text.big}{#if text.mark}<mark>{text.mark}</mark>{/if}
					</b>
					<small>{text.small}</small>
				</button>
			{/each}
		</section>
	{/if}
</div>

<style>
	/* The picture fills the whole art; the page's words flow on top of it. */
	.scene {
		position: absolute;
		inset: 0;
	}
	.scene > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.part {
		position: absolute;
		display: grid;
		align-content: center;
		min-width: 7rem;
		min-height: 60px;
		padding: 0.4rem 0.9rem;
		border: 0;
		border-radius: 18px;
		background: var(--poster-paper);
		color: var(--body-ink);
		text-align: left;
		line-height: 1.2;
		box-shadow: 0 6px 18px color-mix(in srgb, var(--body-ink) 16%, transparent);
	}
	.part b {
		font-size: 1.5rem;
		font-weight: 750;
		letter-spacing: -0.03em;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.part small {
		font-size: 0.875rem;
	}
	.part mark {
		margin-left: 0.4rem;
		padding: 0.05rem 0.5rem;
		border-radius: 99px;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
		font-size: 0.9375rem;
		font-weight: 650;
		letter-spacing: 0;
		vertical-align: middle;
	}
	@container athlete (min-width: 43.25rem) {
		.part {
			padding: 0.7rem 1.2rem;
			border-radius: 22px;
		}
		.part b {
			font-size: 2.25rem;
		}
		.part small {
			font-size: 1rem;
		}
	}
</style>
