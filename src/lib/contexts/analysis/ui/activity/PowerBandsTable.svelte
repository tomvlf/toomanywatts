<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { PowerBand, PowerBands } from '../../application/queries/activity-detail';
	import { bandRange, bandsTakeaway, share } from './power-bands';

	/**
	 * Time in power zones (seven from the samples, or the four stored bands) as one table whose last column is the bar, so the
	 * chart and its data table are the same element (DESIGN.md rules 1 and 6). Zones are named
	 * in text; the bar is length only, never color alone. Sortable by every column.
	 */
	let {
		bands,
		ftp,
		analyzed
	}: { bands: PowerBands | null; ftp: number | null; analyzed: boolean } = $props();

	type Column = 'zone' | 'minutes';
	let column = $state<Column>('zone');
	let descending = $state(false);

	const rows = $derived.by(() => {
		if (!bands) return [];
		const order = (band: PowerBand) =>
			column === 'zone' ? bands.bands.indexOf(band) : band.minutes;
		return [...bands.bands].sort((a, b) =>
			descending ? order(b) - order(a) : order(a) - order(b)
		);
	});

	function sort(next: Column) {
		if (next === column) descending = !descending;
		else {
			column = next;
			descending = next === 'minutes';
		}
	}
	const ariaSort = (name: Column) =>
		column === name ? (descending ? 'descending' : 'ascending') : undefined;
</script>

<section aria-labelledby="bands-heading">
	<h2 id="bands-heading">Where the time went</h2>
	{#if bands}
		<p>{bandsTakeaway(bands)}</p>
		<div class="table-wrap">
			<table>
				<caption class="sr-only">Time in power zones, sortable by zone and time</caption>
				<thead>
					<tr>
						<th scope="col" aria-sort={ariaSort('zone')}>
							<button type="button" onclick={() => sort('zone')}>Zone</button>
						</th>
						<th scope="col">Range</th>
						<th scope="col" aria-sort={ariaSort('minutes')}>
							<button type="button" onclick={() => sort('minutes')}>Time</button>
						</th>
						<th scope="col">Share</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as band (band.id)}
						<tr>
							<th scope="row">{band.zone} {band.name}</th>
							<td class="range">{bandRange(band, ftp)}</td>
							<td>{formatClock(band.minutes * 60)}</td>
							<td class="share">
								<div class="meter">
									<span class="track" aria-hidden="true">
										<span class="bar" style:inline-size="{share(band, bands)}%"></span>
									</span>
									<span class="value">{share(band, bands)}%</span>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else if analyzed}
		<p>
			--. Time in power zones needs measured power and an FTP in effect on this date. Add one on the <a
				href={resolve('/athlete')}
			>
				Athlete page
			</a>; this activity is then analyzed again.
		</p>
	{:else}
		<p>--. Shown once the background analysis reaches this activity.</p>
	{/if}
</section>

<style>
	.table-wrap {
		overflow-x: auto;
	}
	table {
		border-collapse: collapse;
		inline-size: 100%;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.35rem 0.6rem;
		text-align: left;
		border-bottom: 1px solid var(--color-border);
		white-space: nowrap;
	}
	th button {
		font: inherit;
		font-weight: 700;
		color: inherit;
		border: none;
		background: none;
		padding: 0;
		min-height: 44px;
		cursor: pointer;
		text-decoration: underline dotted;
	}
	.range {
		color: var(--color-muted);
	}
	.share {
		inline-size: 40%;
		min-inline-size: 8rem;
	}
	.meter {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.track {
		flex: 1;
		block-size: 0.9rem;
	}
	.bar {
		display: block;
		block-size: 100%;
		background: var(--color-series-1);
		border-radius: 2px;
	}
	.value {
		min-inline-size: 3ch;
		text-align: end;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
