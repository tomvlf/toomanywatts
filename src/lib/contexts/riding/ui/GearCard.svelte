<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ShiftingSnapshot } from '../application/use-cases/RideShifting';

	/**
	 * Virtual gears on the cockpit: the gear as `12/24`, the ERG target it asks for, and two
	 * 48 px shift buttons. ArrowUp and ArrowDown shift too (the page maps them). The end of the
	 * table and a cadence bailout are said in words, never by color alone.
	 */
	let {
		snapshot,
		onshift
	}: {
		snapshot: ShiftingSnapshot;
		onshift: (by: number) => void;
	} = $props();

	const lowest = $derived(snapshot.gear <= 0);
	const highest = $derived(snapshot.gear >= snapshot.gearCount - 1);
	const target = $derived(
		snapshot.bailout.active
			? 'Light resistance'
			: snapshot.targetWatts === null
				? '--'
				: `${snapshot.targetWatts} W`
	);
</script>

<section class="gear" aria-label="Gear">
	<div class="head">
		<p class="label">Gear</p>
		<p class="value" aria-live="polite">{snapshot.label}</p>
	</div>
	<div class="shift">
		<button class="round" aria-label="Shift down" disabled={lowest} onclick={() => onshift(-1)}>
			−
		</button>
		<p class="target">Target {target}</p>
		<button class="round" aria-label="Shift up" disabled={highest} onclick={() => onshift(1)}>
			+
		</button>
	</div>
	{#if snapshot.limited}<p class="note" role="status">
			{lowest ? 'Lowest gear: there is no easier one.' : 'Highest gear: there is no harder one.'}
		</p>{/if}
	{#if snapshot.bailout.active}<p class="note" role="status">Pedal ≥ 60 rpm to resume ERG</p>{/if}
	{#if snapshot.trainer.error}<p class="note" role="alert">
			Shifting refused: {snapshot.trainer.error}
		</p>{/if}
</section>

<style>
	.gear {
		display: grid;
		gap: 0.5rem;
	}
	.gear p {
		margin: 0;
		max-width: none;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	.value {
		font-family: var(--cockpit-figures);
		font-size: 2.25rem;
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
	}
	.shift {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.round {
		flex: none;
		width: 3.5rem;
		height: 3.5rem;
		padding: 0;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.75rem;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.round:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.target {
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text);
	}
	.note {
		font-size: 1rem;
		color: var(--color-muted);
	}
</style>
