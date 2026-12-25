<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The zones sheet of the Athlete page: the sport's zone sets, with a button into the
	// threshold sheet that derives them. Shows what the page read; reads nothing itself.
	import type { SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportZones } from '../../application/dto';
	import Sheet from '$lib/ui/Sheet.svelte';
	import ZonesView, { type ZoneKind } from './ZonesView.svelte';

	let {
		sport,
		open = $bindable(false),
		zones,
		onField
	}: {
		sport: SportId;
		open?: boolean;
		/** Null while the page still reads them. */
		zones: Result<SportZones> | null;
		/** Open the threshold sheet for the kind shown: the main threshold or heart rate. */
		onField: (field: 'main' | 'hr') => void;
	} = $props();

	let kind = $state<ZoneKind>();

	/** The threshold the shown zones derive from, as a button into its sheet. */
	const source = $derived.by(() => {
		if (!zones?.ok) return null;
		const { heartRate, pace, power } = zones.value;
		if (kind === 'heartRate')
			return (
				heartRate &&
				({ field: 'hr', text: `Threshold heart rate ${heartRate.threshold} bpm` } as const)
			);
		if (pace)
			return { field: 'main', text: `Threshold pace ${formatPace(pace.threshold)}` } as const;
		return power && ({ field: 'main', text: `FTP ${power.threshold} W` } as const);
	});
</script>

<Sheet bind:open title="Zones">
	{#if !zones}
		<p role="status">Loading…</p>
	{:else if !zones.ok}
		<p role="alert">{zones.error}</p>
	{:else}
		<ZonesView {sport} zones={zones.value} bind:kind />
		{#if source}
			<button type="button" class="go quiet" onclick={() => onField(source.field)}>
				{source.text}
			</button>
		{/if}
	{/if}
</Sheet>

<style>
	.go {
		width: 100%;
		margin-top: 1rem;
	}
</style>
