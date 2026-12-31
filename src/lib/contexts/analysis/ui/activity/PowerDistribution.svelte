<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import type { DistributionBin } from '../../application/queries/activity-streams';
	import { binLabel, distributionTakeaway, visibleBins } from './distribution';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * Time in each power bin, as a sortable table whose last column is the bar (DESIGN.md
	 * rules 1 and 6): the table is the chart, so every value is readable without a pointer.
	 */
	let { bins, width }: { bins: readonly DistributionBin[]; width: number } = $props();

	/** The rows of the table. */
	const rows = $derived(visibleBins(bins));
	/** All seconds together. */
	const total = $derived(rows.reduce((sum, bin) => sum + bin.seconds, 0));
	/** The most seconds in one row; its bar is the longest. */
	const most = $derived(Math.max(1, ...rows.map((bin) => bin.seconds)));
	/** The columns that can be sorted. */
	type Column = 'from' | 'seconds';
	/** The column the table is sorted by. */
	let column = $state<Column>('from');
	/** Whether the largest comes first. */
	let descending = $state(false);
	/** The rows in the chosen order. */
	const sorted = $derived(
		[...rows].sort((a, b) =>
			a[column] === b[column]
				? a.from - b.from
				: descending
					? b[column] - a[column]
					: a[column] - b[column]
		)
	);
	/** Sorts by a column, or turns the order around. */
	function sort(next: Column) {
		if (next === column) descending = !descending;
		else {
			column = next;
			descending = next === 'seconds';
		}
	}
	/** The share of the time, in whole percent. */
	const share = (seconds: number) => (total ? Math.round((seconds / total) * 100) : 0);
</script>

<section aria-labelledby="distribution-heading">
	<h2 id="distribution-heading">{m.power_distribution}</h2>
	<p>{distributionTakeaway(rows)}</p>
	<div class="table-wrap">
		<table>
			<caption class="sr-only">{m.time_with_power_bins(width)}</caption>
			<thead>
				<tr>
					{#each [{ key: 'from', label: m.stat_power }, { key: 'seconds', label: m.stat_time }] as const as { key, label } (key)}
						<th
							scope="col"
							aria-sort={column === key ? (descending ? 'descending' : 'ascending') : undefined}
						>
							<button type="button" onclick={() => sort(key)}>{label}</button>
						</th>
					{/each}
					<th scope="col">{m.share_of_time_with_power}</th>
				</tr>
			</thead>
			<tbody>
				{#each sorted as bin (bin.from)}
					<tr>
						<th scope="row">{binLabel(bin)}</th>
						<td>{formatClock(bin.seconds)}</td>
						<td class="share">
							<div class="meter">
								<span class="track" aria-hidden="true">
									<span class="bar" style:inline-size="{(bin.seconds / most) * 100}%"></span>
								</span>
								<span class="value">{share(bin.seconds)}%</span>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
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
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
	}
	tbody th {
		font-weight: 500;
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
	.share {
		inline-size: 50%;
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
		min-inline-size: 4ch;
		text-align: end;
	}
	p {
		max-width: 62ch;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
