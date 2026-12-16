<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Gap } from './cockpit';

	/**
	 * The big live number (power, or pace on foot) with an under/on/over gauge against the
	 * target and the zone in words. Null shows `--` and "Waiting for power"; the gauge and the
	 * zone appear only with a measurement. Not a live region: the cockpit's status line
	 * announces state changes, never every reading.
	 */
	let {
		label,
		value,
		waiting,
		gap = null,
		zone = null
	}: {
		label: string;
		/** The formatted reading, `--` when unmeasured. */
		value: string;
		/** Shown instead of the gauge while no reading has arrived. */
		waiting: string | null;
		gap?: Gap | null;
		zone?: string | null;
	} = $props();

	const STATE = { under: 'Under target', on: 'On target', over: 'Over target' } as const;
</script>

<div class="live">
	<p class="label">{label}</p>
	<p class="value">{value}</p>
	{#if zone}<p class="zone">{zone}</p>{/if}
	{#if waiting}
		<p class="waiting">{waiting}</p>
	{:else if gap}
		<div class="gauge" data-state={gap.state}>
			<div class="track" aria-hidden="true">
				<span class="band"></span>
				<span class="mark" style:left="{50 + gap.position * 50}%"></span>
			</div>
			<p class="gap">{STATE[gap.state]} · {gap.label}</p>
		</div>
	{/if}
</div>

<style>
	/* A column with even gaps: child margins stay zero, so no rule fights over them. */
	.live {
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.3rem;
	}
	.live p {
		margin: 0;
	}
	.gauge {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding-top: 0.3rem;
	}
	.label {
		color: var(--color-muted);
	}
	.value {
		font-size: clamp(2.75rem, 11vw, 4.5rem);
		font-weight: 750;
		line-height: 1.1;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
		color: var(--action);
	}
	.zone {
		display: inline-block;
		padding: 0.1rem 0.6rem;
		border-radius: 999px;
		background: var(--color-action-soft);
		color: var(--color-action-strong);
		font-weight: 700;
	}
	.waiting {
		font-weight: 700;
	}
	.track {
		position: relative;
		height: 0.75rem;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
	}
	/* The middle third is "on target". */
	.band {
		position: absolute;
		inset: 0 33.3%;
		background: var(--color-ok-soft);
	}
	.mark {
		position: absolute;
		top: -0.3rem;
		bottom: -0.3rem;
		width: 0.3rem;
		margin-left: -0.15rem;
		border-radius: 2px;
		background: var(--color-text);
	}
	.gap {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.gauge[data-state='under'] .gap,
	.gauge[data-state='over'] .gap {
		color: var(--color-danger);
	}
</style>
