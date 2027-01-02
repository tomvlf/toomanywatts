<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The picture of Your body: the room with the round window, the figure on the scale, the cat
	// and the bottle that holds the day's form, and the dotted lead lines to the three labels. Each
	// label is a value button that opens the threshold sheet and, when the app suggests a better
	// value, a mark button that accepts the suggestion in one tap; both stay HTML, and the room is
	// ATHLETE.room of src/lib/ui/art, which draws the lines to their boxes. The picture is
	// decoration; everything it says is in the labels.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { ATHLETE, type AthleteLabel, type AthleteRoom } from '$lib/ui/art/athlete.js';
	import type { FRONTS } from '$lib/ui/art/fronts.js';
	import { waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import type { Body as Figure } from './body';
	import { figureBox, placeLabels, type LabelField, type LabelSize } from './body-layout';
	import { messages } from '../messages';

	/** The scene's words. */
	const m = messages();

	let {
		who,
		ride,
		sport,
		kg,
		full,
		labels,
		wordsHeight = 0,
		onLabel,
		onAccept,
		accepting = false
	}: {
		/** The chosen figure. */
		who: Figure;
		/** Whether the figure is dressed for a ride. */
		ride: boolean;
		/** The sport whose room and figure this is. */
		sport: string;
		/** The weight in kg; null leaves the scales' needle in the middle. */
		kg: number | null;
		/** The water in the bottle on the floor, from 0 to 1: the newest day's form. */
		full: number;
		/**
		 * The three labels' accessible name, big text, small text and optional mark; one may be
		 * absent. The mark is the suggestion's pill: its words and the hidden rest of its name.
		 */
		labels: Partial<
			Record<
				LabelField,
				/** The words of one label. */
				{
					name: string;
					big: string;
					small: string;
					mark: { text: string; suffix: string } | null;
				}
			>
		>;
		/** The height of the words above the picture; the labels start below them. */
		wordsHeight?: number;
		/** Called when a label's value is tapped: open its sheet. */
		onLabel: (field: LabelField) => void;
		/** Called when a label's mark is tapped: accept the suggestion in one tap. */
		onAccept: (field: LabelField) => void;
		/** True while a suggestion is being saved; the marks are then off. */
		accepting?: boolean;
	} = $props();

	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** The part of the page that holds the picture. */
	let host = $state<HTMLElement>();
	/** The water room, loaded only for a sport on the water. */
	let waterArt = $state<typeof FRONTS | null>(null);
	const water = $derived(waterSport(sport) ? sport : null);
	$effect(() => {
		let active = true;
		waterArt = null;
		if (water)
			void waterDrawing(water, 'athlete').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});
	/** Measured label sizes; the places follow them, so long values never touch. */
	let sizes = $state<Record<LabelField, LabelSize>>({
		hr: { width: 140, height: 60 },
		main: { width: 140, height: 60 },
		kg: { width: 140, height: 60 }
	});
	$effect(() => {
		if (!host) return;
		// The labels' text and the picture's size decide the labels' size; read them here so
		// the effect runs again when they change and measures the labels that are then shown.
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
			for (const part of element.querySelectorAll<HTMLElement>('.part')) {
				const field = part.dataset.field as LabelField;
				next[field] = { width: part.offsetWidth, height: part.offsetHeight };
			}
			sizes = next;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		// A label grows when its value arrives or the webfont loads, and the picture does not
		// resize then; observe the labels themselves so their places follow their size.
		for (const part of element.querySelectorAll<HTMLElement>('.part')) {
			observer.observe(part);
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
	const art = $derived.by(() => {
		if (!box) return null;
		const room: AthleteRoom = {
			w,
			h,
			floor: box.y(404),
			pane: { x: box.cx, y: box.y(190), r: box.high * 0.46 },
			who,
			run: !ride,
			kg,
			full,
			labels: boxes
		};
		if (waterSport(sport)) return waterArt?.room(sport, room) ?? null;
		return ATHLETE.room(room);
	});
</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h} bind:this={host}>
	{#if art}
		<Drawing {art} box={[0, 0, w, h]} class="fill" />
		<section aria-label={m.training_thresholds}>
			{#each placed as label (label.field)}
				{const text = $derived(labels[label.field]!)}
				<div
					class="part"
					data-field={label.field}
					style:left="{label.left}px"
					style:top="{label.top}px"
				>
					<button type="button" class="value" onclick={() => onLabel(label.field)}>
						<span class="visually-hidden">{text.name}</span>
						<b>{text.big}</b>
						<small>{text.small}</small>
					</button>
					{#if text.mark}
						<button
							type="button"
							class="mark"
							disabled={accepting}
							onclick={() => onAccept(label.field)}
						>
							<span class="pill">{text.mark.text}</span>
							<span class="visually-hidden">{text.mark.suffix}</span>
						</button>
					{/if}
				</div>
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
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 7rem;
		min-height: 60px;
		padding: 0.4rem 0.9rem;
		border-radius: 18px;
		background: var(--poster-paper);
		color: var(--body-ink);
		box-shadow: 0 6px 18px color-mix(in srgb, var(--body-ink) 16%, transparent);
	}
	.value {
		display: grid;
		align-content: center;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		line-height: 1.2;
		text-align: left;
		cursor: pointer;
	}
	.value b {
		font-size: 1.5rem;
		font-weight: 750;
		letter-spacing: -0.03em;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.value small {
		font-size: 0.875rem;
	}
	/* The mark keeps its small pill looks inside a 44 px tap target. */
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0;
		border: 0;
		border-radius: 99px;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.mark:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.mark .pill {
		padding: 0.05rem 0.5rem;
		border-radius: 99px;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
		font-size: 0.9375rem;
		font-weight: 650;
		letter-spacing: 0;
		white-space: nowrap;
	}
	/* The picture's width, not the page's: beside the panel it can be as narrow as a phone. */
	@container art (min-width: 34rem) {
		.part {
			padding: 0.7rem 1.2rem;
			border-radius: 22px;
		}
		.value b {
			font-size: 2.25rem;
		}
		.value small {
			font-size: 1rem;
		}
		.mark .pill {
			font-size: 1rem;
		}
	}
</style>
