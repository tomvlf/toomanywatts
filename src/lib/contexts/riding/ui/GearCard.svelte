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
		<button class="secondary" aria-label="Shift down" disabled={lowest} onclick={() => onshift(-1)}>
			−
		</button>
		<p class="target">Target {target}</p>
		<button class="secondary" aria-label="Shift up" disabled={highest} onclick={() => onshift(1)}>
			+
		</button>
	</div>
	{#if snapshot.limited}<p class="note" role="status">
			{lowest ? 'Lowest gear: there is no easier one.' : 'Highest gear: there is no harder one.'}
		</p>{/if}
	{#if snapshot.bailout.active}<p class="note" role="status">
			You stopped pedalling, so the trainer eases off. Pedal at 60 rpm or more to return to ERG.
		</p>{/if}
	{#if snapshot.trainer.error}<p class="note" role="alert">
			The trainer refused the shifting target: {snapshot.trainer.error}
		</p>{/if}
</section>

<style>
	.gear {
		display: grid;
		gap: 0.5rem;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.label {
		font-weight: 600;
	}
	.value {
		font-size: 2rem;
		font-variant-numeric: tabular-nums;
	}
	.shift {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.shift button {
		min-width: 3rem;
		min-height: 3rem;
		font-size: 1.25rem;
	}
	.target {
		font-variant-numeric: tabular-nums;
	}
</style>
