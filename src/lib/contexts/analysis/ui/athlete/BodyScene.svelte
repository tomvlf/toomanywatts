<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The picture of Your body: the circle, the floor, the figure on its scales, the dotted lead
	// lines and the three labels, which are the buttons that open the threshold sheets. The
	// picture is decoration; everything it says is in the labels. Ported from
	// docs/prototypes/time-machine/a1-your-body.html.
	import { body, SHAPES, type Body as Figure } from './body';
	import Body from './Body.svelte';
	import { figureBox, placeLabels, type LabelField, type LabelSize } from './body-layout';

	let {
		who,
		ride,
		kg,
		labels,
		wordsHeight = 0,
		onLabel
	}: {
		/** The chosen figure. */
		who: Figure;
		/** Whether the figure is dressed for a ride. */
		ride: boolean;
		/** The weight in kg; null leaves the scales' needle at zero. */
		kg: number | null;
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

	/** A unique name, so two pictures on one page do not mix. */
	const uid = $props.id();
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
		return () => observer.disconnect();
	});

	/** Where the figure stands; null until the size is known. */
	const box = $derived(w > 0 && h > 0 ? figureBox(w, h) : null);
	/** The parts of the figure. */
	const figure = $derived(body(who, ride, kg));
	/** Only the labels that exist; a sport without a heart rate sensor has no heart label. */
	const placed = $derived(
		box ? placeLabels(w, h, sizes, wordsHeight).filter((label) => labels[label.field]) : []
	);
</script>

<div class="scene" bind:clientWidth={w} bind:clientHeight={h} bind:this={host}>
	{#if box}
		<svg viewBox="0 0 {w} {h}" aria-hidden="true">
			<defs>
				<clipPath id="{uid}-leg"><path d={SHAPES[who].leg} /></clipPath>
				<clipPath id="{uid}-arm"><path d={SHAPES[who].arm} /></clipPath>
				<clipPath id="{uid}-torso"><path d={SHAPES[who].torso} /></clipPath>
			</defs>
			<circle cx={box.cx} cy={box.y(190)} r={box.high * 0.46} fill="var(--body-far)" />
			<rect y={box.y(404)} width={w} height={h - box.y(404)} fill="var(--body-floor)" />
			<g transform="translate({box.cx - 100 * box.z} {box.top}) scale({box.z})">
				<Body parts={figure} clipPrefix={uid} />
			</g>
			<g stroke="var(--body-ink)" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 6">
				{#each placed as label (label.field)}
					<path d="M{label.line[0][0]} {label.line[0][1]}L{label.line[1][0]} {label.line[1][1]}" />
				{/each}
			</g>
		</svg>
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
	.scene > svg {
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
