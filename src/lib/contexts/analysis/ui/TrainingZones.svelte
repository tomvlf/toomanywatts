<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { SPORTS, type SportDescriptor, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import { bus } from '$lib/composition';
	import type { SportZones, TrainingZone, ZoneSet } from '../application/dto';

	let { zones }: { zones: (sport: SportId) => Promise<Result<SportZones>> } = $props();

	const sports: readonly SportDescriptor[] = Object.values(SPORTS);
	let bySport = $state.raw<Record<string, Result<SportZones> | undefined>>({});

	async function load(sport: SportId) {
		const result = await zones(sport);
		bySport = { ...bySport, [sport]: result };
	}

	onMount(() => {
		for (const sport of sports) void load(sport.id);
		// A saved, removed or estimated threshold redraws that sport's zones at once.
		return bus.on('ThresholdsChanged', (event) => void load(event.sport));
	});

	const clock = (seconds: number) => formatPace(seconds).replace(' min/km', '');

	function bpm(zone: TrainingZone) {
		if (zone.low === null) return `up to ${zone.high} bpm`;
		if (zone.high === null) return `${zone.low} bpm and up`;
		return `${zone.low}–${zone.high} bpm`;
	}

	function watts(zone: TrainingZone) {
		if (zone.low === null) return `up to ${zone.high} W`;
		if (zone.high === null) return `${zone.low} W and up`;
		return `${zone.low}–${zone.high} W`;
	}

	/** Pace `low` is the slowest end of a zone and `high` its fastest. */
	function pace(zone: TrainingZone) {
		if (zone.low === null) return `slower than ${formatPace(zone.high)}`;
		if (zone.high === null) return `faster than ${formatPace(zone.low)}`;
		return `${clock(zone.low)}–${formatPace(zone.high)}`;
	}
</script>

{#snippet table(
	sport: SportDescriptor,
	set: ZoneSet | null,
	kind: string,
	column: string,
	threshold: string,
	show: (value: number) => string,
	range: (zone: TrainingZone) => string
)}
	{#if set}
		<table>
			<caption>{sport.label} {kind} zones, {threshold} {show(set.threshold)}</caption>
			<thead>
				<tr><th scope="col">Zone</th><th scope="col">{column}</th></tr>
			</thead>
			<tbody>
				{#each set.zones as zone (zone.id)}
					<tr>
						<th scope="row">Z{zone.id} {zone.name}</th>
						<td>{range(zone)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<p>No {sport.label} {threshold} yet. Add one below to see {kind} zones.</p>
	{/if}
{/snippet}

<section class="zones" aria-labelledby="zones-heading">
	<h2 id="zones-heading">Training zones</h2>
	<p>
		Calculated from the thresholds in effect today, after Joe Friel’s seven-zone tables for heart
		rate and pace and Andrew Coggan’s seven power levels. They describe your thresholds; they are
		not a target and not medical advice.
	</p>
	{#each sports as sport (sport.id)}
		{@const result = bySport[sport.id]}
		<h3>{sport.label}</h3>
		{#if !result}
			<p role="status">Reading {sport.label} thresholds...</p>
		{:else if !result.ok}
			<p role="alert">Couldn’t read the {sport.label} zones. {result.error}</p>
		{:else}
			<div class="tables">
				{#if sport.outdoorSensors.includes('hr')}
					{@render table(
						sport,
						result.value.heartRate,
						'heart rate',
						'Heart rate',
						'threshold heart rate',
						(value) => `${value} bpm`,
						bpm
					)}
				{/if}
				{#if sport.unit === 'watts'}
					{@render table(
						sport,
						result.value.power,
						'power',
						'Power',
						'FTP',
						(value) => `${value} W`,
						watts
					)}
				{/if}
				{#if sport.unit === 'pace'}
					{@render table(
						sport,
						result.value.pace,
						'pace',
						'Pace',
						'threshold pace',
						formatPace,
						pace
					)}
				{/if}
			</div>
		{/if}
	{/each}
</section>

<style>
	.zones h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.zones h3 {
		font-size: 1.1rem;
		margin-top: 1.5rem;
	}
	.tables {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.5rem;
		align-items: start;
	}
	table {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	caption {
		text-align: start;
		font-weight: 650;
		padding-bottom: 0.5rem;
	}
	th,
	td {
		text-align: start;
		padding: 0.5rem 1rem 0.5rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	tbody th {
		font-weight: 500;
	}
</style>
