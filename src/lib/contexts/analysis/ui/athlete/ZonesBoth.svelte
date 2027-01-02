<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	// The zones table of Your body: seven rows, zone, watts or pace and heart together, each
	// range as the prototype writes it. A missing threshold shows `--` in its own column; a sport
	// without a heart rate sensor has no Heart column. "Not medical advice" stays under it.
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportZones } from '../../application/dto';
	import { zoneName } from '../zone-names';
	import { zoneRangeShort } from './zones-text';
	import { messages } from '../messages';

	/** The table's words. */
	const m = messages();

	let {
		sport,
		zones,
		usesHr
	}: {
		/** The chosen sport. */
		sport: SportId;
		/** Null while the page still reads them. */
		zones: Result<SportZones> | null;
		/** Whether the sport has a heart rate sensor. */
		usesHr: boolean;
	} = $props();

	/** What the app knows about this sport. */
	const descriptor = $derived(getSport(sport));
	/** Whether this sport is measured in watts. */
	const watts = $derived(descriptor.ok && descriptor.value.unit === 'watts');
	/** Whether pace is shown per 100 metres rather than per kilometre. */
	const swim = $derived(sport === 'swim');
	/** The name of the table. */
	const title = $derived(
		sport === 'row' ? m.row_zones : watts ? m.bike_zones : swim ? m.swim_zones : m.run_zones
	);
	/** The zones for power or pace; null when unknown. */
	const main = $derived(zones?.ok ? (watts ? zones.value.power : zones.value.pace) : null);
	/** The zones for heart rate; null when unknown. */
	const heart = $derived(zones?.ok && usesHr ? zones.value.heartRate : null);
	/** The seven rows of the table. */
	const rows = $derived(
		Array.from({ length: 7 }, (_, index) => ({
			name: zoneName(index),
			main: main ? zoneRangeShort(watts ? 'power' : 'pace', main.zones[index]!) : '--',
			bpm: heart ? zoneRangeShort('heartRate', heart.zones[index]!) : '--'
		}))
	);
</script>

<section aria-label={m.training_zones}>
	{#if zones && !zones.ok}
		<p role="alert">{phrase(zones.error)}</p>
	{:else}
		<table>
			<caption class="visually-hidden">
				{title}
			</caption>
			<thead>
				<tr>
					<th><span class="visually-hidden">{m.zone}</span></th>
					<th>{watts ? m.watts : swim ? m.min_per_100m : m.min_per_km}</th>
					{#if usesHr}<th>{m.heart}</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each rows as row, index (index)}
					<tr>
						<th scope="row">
							<i aria-hidden="true" style:background="var(--color-zone-{index + 1})"></i>
							{row.name}
						</th>
						<td>{row.main}</td>
						{#if usesHr}<td>{row.bpm}</td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="note">{m.not_medical_advice}</p>
	{/if}
</section>

<style>
	section {
		padding: 0 clamp(0rem, 6vw - 3.4rem, 1.25rem);
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		height: 44px;
		padding: 0 0.4rem;
		border-bottom: 1px solid var(--color-border);
		text-align: right;
		font-weight: 500;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	th:first-child {
		text-align: left;
		font-weight: 550;
	}
	thead th {
		height: 36px;
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	tr:last-child > * {
		border-bottom: 0;
	}
	th i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 0.5rem;
		border-radius: 3px;
		vertical-align: baseline;
	}
	td {
		color: var(--color-muted);
	}
	.note {
		margin: 0.6rem 0 0;
		color: var(--color-muted);
		font-size: 0.875rem;
	}
</style>
