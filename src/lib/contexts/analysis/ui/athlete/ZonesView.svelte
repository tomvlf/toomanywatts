<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts" module>
	/** Which of a sport's zone sets is shown. */
	export type ZoneKind = 'power' | 'pace' | 'heartRate';
</script>

<script lang="ts">
	// A sport's zone sets behind a segmented control, for the Athlete panel and its zones sheet.
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import type { SportZones } from '../../application/dto';
	import ZoneTable from './ZoneTable.svelte';

	let {
		sport,
		zones,
		kind = $bindable()
	}: {
		sport: SportId;
		zones: SportZones;
		/** The set shown; settles on the sport's main set when the sport has no such set. */
		kind?: ZoneKind;
	} = $props();

	const descriptor = $derived(getSport(sport));
	const label = $derived(descriptor.ok ? descriptor.value.label : sport);
	const kinds = $derived.by((): ZoneKind[] => {
		if (!descriptor.ok) return ['power'];
		const main = descriptor.value.unit === 'pace' ? 'pace' : 'power';
		return descriptor.value.outdoorSensors.includes('hr') ? [main, 'heartRate'] : [main];
	});
	const shown = $derived(kind && kinds.includes(kind) ? kind : kinds[0]!);
	const names: Record<ZoneKind, string> = { power: 'Power', pace: 'Pace', heartRate: 'Heart rate' };
</script>

{#if kinds.length > 1}
	<div class="seg" role="group" aria-label="Zones by">
		{#each kinds as option (option)}
			<button type="button" aria-pressed={shown === option} onclick={() => (kind = option)}>
				{names[option]}
			</button>
		{/each}
	</div>
{/if}
<ZoneTable {label} kind={shown} {zones} />

<style>
	.seg {
		display: flex;
		padding: 4px;
		margin-bottom: 1rem;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	.seg button {
		flex: 1;
		min-height: 44px;
		border: 0;
		border-radius: 99px;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		transition: background-color 0.15s;
	}
	.seg button[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.seg button:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
