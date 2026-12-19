<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { getSport, type SportDescriptor, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import { bus } from '$lib/composition';
	import type { SportZones, TrainingZone, ZoneSet } from '../application/dto';
	import ZoneRibbon from './ZoneRibbon.svelte';

	let { sport, zones }: { sport: SportId; zones: (sport: SportId) => Promise<Result<SportZones>> } =
		$props();

	const descriptor = $derived.by(() => {
		const found = getSport(sport);
		return found.ok ? found.value : null;
	});
	let result = $state.raw<Result<SportZones> | null>(null);

	async function load(id: SportId) {
		const next = await zones(id);
		if (id === sport) result = next;
	}

	$effect(() => {
		const id = sport;
		result = null;
		void load(id);
	});

	// A saved, removed or estimated threshold redraws that sport's zones at once.
	onMount(() =>
		bus.on('ThresholdsChanged', (event) => {
			if (event.sport === sport) void load(sport);
		})
	);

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
	available: boolean,
	kind: string,
	column: string,
	threshold: string,
	show: (value: number) => string,
	range: (zone: TrainingZone) => string
)}
	{#if set}
		<div class="set">
			<table>
				<caption>{sport.label} {kind} zones, {threshold} {show(set.threshold)}</caption>
				<thead>
					<tr><th scope="col">Zone</th><th scope="col">{column}</th></tr>
				</thead>
				<tbody>
					{#each set.zones as zone, index (zone.id)}
						<tr>
							<th scope="row">
								<span
									class="swatch"
									aria-hidden="true"
									style:background="var(--color-zone-{Math.min(7, index + 1)})"
								></span>
								Z{zone.id}
								{zone.name}
							</th>
							<td>{range(zone)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<ZoneRibbon {set} pace={kind === 'pace'} />
		</div>
	{:else if !available}
		<p>
			There is no {kind} zone table for {sport.label} yet, so no {kind} zones are shown rather than borrowing
			another sport’s.
		</p>
	{:else}
		<p>No {sport.label} {threshold} yet. Add one below to see {kind} zones.</p>
	{/if}
{/snippet}

<section class="zones" aria-labelledby="zones-heading">
	<h2 id="zones-heading">Training zones</h2>
	{#if !descriptor}
		<p role="alert">Unknown sport.</p>
	{:else if !result}
		<p role="status">Reading {descriptor.label} thresholds...</p>
	{:else if !result.ok}
		<p role="alert">Couldn’t read the {descriptor.label} zones. {result.error}</p>
	{:else}
		<div class="tables">
			{#if descriptor.unit === 'watts'}
				{@render table(
					descriptor,
					result.value.power,
					result.value.tables.power,
					'power',
					'Power',
					'FTP',
					(value) => `${value} W`,
					watts
				)}
			{/if}
			{#if descriptor.unit === 'pace'}
				{@render table(
					descriptor,
					result.value.pace,
					result.value.tables.pace,
					'pace',
					'Pace',
					'threshold pace',
					formatPace,
					pace
				)}
			{/if}
			{#if descriptor.outdoorSensors.includes('hr')}
				{@render table(
					descriptor,
					result.value.heartRate,
					result.value.tables.heartRate,
					'heart rate',
					'Heart rate',
					'threshold heart rate',
					(value) => `${value} bpm`,
					bpm
				)}
			{/if}
		</div>
	{/if}
</section>

<style>
	.zones h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.set {
		flex: 1 1 18rem;
		max-width: 36rem;
	}
	.tables {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.5rem;
		align-items: start;
	}
	table {
		width: 100%;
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
	.swatch {
		display: inline-block;
		width: 0.75rem;
		height: 0.75rem;
		margin-right: 0.4rem;
		border: 1px solid var(--color-control-border);
		border-radius: 2px;
		vertical-align: -0.05rem;
	}
</style>
