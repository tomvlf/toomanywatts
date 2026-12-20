<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Gap } from './cockpit';

	/**
	 * The cockpit's hero: the big live number (power, or pace on foot) with its unit, the zone
	 * in words beside a swatch, the target between minus and plus, the zone bar and the ride
	 * figures. Null shows `--` and "Waiting for power"; the zone, the gap and the bar's marker
	 * appear only with a measurement. Not a live region: the cockpit's status line announces
	 * state changes, never every reading.
	 */
	let {
		label,
		unit,
		value,
		waiting,
		gap = null,
		zone = null,
		extra = null,
		zoneAt = null,
		bar = false,
		target,
		children
	}: {
		label: string;
		/** Shown beside the number and read after it, e.g. "W" or "min/km". */
		unit: string;
		/** The number alone, `--` when unmeasured. */
		value: string;
		/** Shown instead of the gap while no reading has arrived. */
		waiting: string | null;
		gap?: Gap | null;
		/** A figure appended to the gap line, e.g. the step's average power. */
		extra?: string | null;
		/** The zone number and name, e.g. { number: 3, label: "Z3 Tempo" }. */
		zone?: { number: number; label: string } | null;
		/** Where the reading sits on the zone bar, 0 to 1; null hides the marker. */
		zoneAt?: number | null;
		/** Show the zone bar: power with an FTP. */
		bar?: boolean;
		/** The target card under the number. */
		target?: Snippet;
		/** The ride figures at the bottom of the card. */
		children?: Snippet;
	} = $props();

	const STATE = { under: 'Under target', on: 'On target', over: 'Over target' } as const;
</script>

<div class="hero">
	<div class="head">
		<p class="label">{label}</p>
		{#if zone}
			<p class="zone" style:--zone="var(--color-zone-{zone.number})">
				<span class="swatch" aria-hidden="true"></span>{zone.label}
			</p>
		{/if}
	</div>
	<p class="value">
		{value}{#if value !== '--'}<span class="unit">{` ${unit}`}</span>{/if}
	</p>
	{#if waiting}
		<p class="note">{waiting}</p>
	{:else if gap}
		<p class="note" data-state={gap.state}>
			{STATE[gap.state]}, {gap.label}{#if extra}<span class="extra">, {extra}</span>{/if}
		</p>
	{:else if extra}
		<p class="note">{extra}</p>
	{/if}
	{@render target?.()}
	{#if bar}
		<div class="bar" aria-hidden="true">
			{#each [1, 2, 3, 4, 5, 6, 7] as n (n)}<span style:--zone="var(--color-zone-{n})"
				></span>{/each}
			{#if zoneAt !== null}<i style:left="{zoneAt * 100}%"></i>{/if}
		</div>
	{/if}
	{@render children?.()}
</div>

<style>
	.hero {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding-block: 0.75rem;
	}
	.hero p {
		margin: 0;
		max-width: none;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	/* The zone in words; its hue is a swatch beside the words, never the only cue. */
	.zone {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-text);
	}
	.swatch {
		flex: none;
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 999px;
		background: var(--zone);
	}
	.value {
		font-family: var(--cockpit-figures);
		/* Shrinks with a short screen too, so the cockpit fits one phone view. */
		font-size: clamp(4rem, min(24vw, 12dvh), 9rem);
		font-weight: 800;
		line-height: 0.95;
		letter-spacing: -0.01em;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
		padding-block: clamp(0rem, 0.5dvh, 0.75rem);
	}
	.unit {
		font-family: system-ui, sans-serif;
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-muted);
	}
	.note {
		font-size: 1rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
	}
	/* The step average stays muted when the gap turns red. */
	.note .extra {
		color: var(--color-muted);
	}
	.note[data-state='under'],
	.note[data-state='over'] {
		color: var(--color-danger);
	}
	.bar {
		position: relative;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		height: 0.5rem;
		margin-block: 0.25rem;
		border-radius: 999px;
		overflow: visible;
	}
	.bar span {
		background: var(--zone);
	}
	.bar span:first-child {
		border-radius: 999px 0 0 999px;
	}
	.bar span:nth-child(7) {
		border-radius: 0 999px 999px 0;
	}
	.bar i {
		position: absolute;
		top: -0.35rem;
		bottom: -0.35rem;
		width: 0.35rem;
		margin-left: -0.175rem;
		border-radius: 999px;
		background: var(--color-text);
		outline: 2px solid var(--color-bg);
	}
</style>
