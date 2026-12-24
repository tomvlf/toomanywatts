<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// One zone set as a table: the accessible form of the zones (DESIGN.md rule 6), with the
	// ribbon drawing beside it. Empty states name what is missing, never a zero.
	import { formatPace } from '$lib/shared-kernel/units';
	import type { SportZones, ZoneSet } from '../../application/dto';
	import ZoneRibbon from '../ZoneRibbon.svelte';
	import { zoneRange } from './zones-text';

	let {
		label,
		kind,
		zones
	}: {
		/** The sport's label, as in "Ride power zones". */
		label: string;
		kind: 'power' | 'pace' | 'heartRate';
		zones: SportZones;
	} = $props();

	const KINDS = {
		power: { name: 'power', column: 'Power', threshold: 'FTP', show: (v: number) => `${v} W` },
		pace: {
			name: 'pace',
			column: 'Pace',
			threshold: 'threshold pace',
			show: (v: number) => formatPace(v)
		},
		heartRate: {
			name: 'heart rate',
			column: 'Heart rate',
			threshold: 'threshold heart rate',
			show: (v: number) => `${v} bpm`
		}
	} as const;

	const meta = $derived(KINDS[kind]);
	const set = $derived<ZoneSet | null>(
		kind === 'power' ? zones.power : kind === 'pace' ? zones.pace : zones.heartRate
	);
	const available = $derived(
		kind === 'power'
			? zones.tables.power
			: kind === 'pace'
				? zones.tables.pace
				: zones.tables.heartRate
	);
</script>

{#if set}
	<div class="set">
		<table>
			<caption>{label} {meta.name} zones, {meta.threshold} {meta.show(set.threshold)}</caption>
			<thead>
				<tr><th scope="col">Zone</th><th scope="col">{meta.column}</th></tr>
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
						<td>{zoneRange(kind, zone)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<ZoneRibbon {set} pace={kind === 'pace'} />
	</div>
{:else if !available}
	<p>No {meta.name} zones for {label}.</p>
{:else}
	<p>No {meta.threshold}.</p>
{/if}

<style>
	.set {
		max-width: 36rem;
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
