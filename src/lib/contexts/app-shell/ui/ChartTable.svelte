<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		chartRows,
		formatCell,
		formatX,
		sortChartRows,
		type ChartColumns,
		type ChartSort
	} from './chart-table';
	import { messages } from './messages';

	/**
	 * The data behind a canvas chart as a sortable table (DESIGN.md rules 1 and 6), one
	 * disclosure level down so a long history does not push the page around. Rows render only
	 * while the table is open; missing values stay `--`.
	 */
	let {
		data,
		labels,
		time = false,
		caption
	}: {
		/** The numbers of the chart: first the horizontal axis, then one list per line. */
		data: ChartColumns;
		/** The name of each line. */
		labels: readonly string[];
		/** Whether the horizontal axis holds dates. */
		time?: boolean;
		/** What the table is about. */
		caption: string;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	/** Whether the table is folded open. */
	let open = $state(false);
	// Newest or longest first: the latest day is usually the question.
	let sort = $state<ChartSort>({ column: -1, descending: true });
	/** The number of rows. */
	const count = $derived(chartRows(data).length);
	/** The rows in the chosen order; none while the table is closed. */
	const rows = $derived(open ? sortChartRows(chartRows(data), sort) : []);
	/** The titles of the columns. */
	const headers = $derived([time ? m.chart_date : m.chart_duration, ...labels]);

	/** Sort by a column; the same column again turns the order around. */
	function by(column: number) {
		sort =
			sort.column === column
				? { column, descending: !sort.descending }
				: { column, descending: true };
	}
</script>

<details bind:open>
	<summary>{m.chart_table(count)}</summary>
	{#if open}
		<div class="table-wrap">
			<table>
				<caption class="sr-only">{m.chart_sortable(caption)}</caption>
				<thead>
					<tr>
						{#each headers as header, i (header)}
							<th
								scope="col"
								aria-sort={sort.column === i - 1
									? sort.descending
										? 'descending'
										: 'ascending'
									: undefined}
							>
								<button type="button" onclick={() => by(i - 1)}>
									{header}<span aria-hidden="true" class="arrow">
										{sort.column === i - 1 ? (sort.descending ? '▼' : '▲') : ''}
									</span>
								</button>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.index)}
						<tr>
							<td>{formatX(row.x, time)}</td>
							{#each row.values as value, i (i)}<td>{formatCell(value)}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</details>

<style>
	summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.6rem;
		cursor: pointer;
		font-weight: 650;
		color: var(--action);
	}
	.table-wrap {
		overflow-x: auto;
		max-height: 24rem;
		overflow-y: auto;
	}
	table {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.35rem 0.6rem;
		text-align: right;
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
	}
	th:first-child,
	td:first-child {
		text-align: left;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--color-bg);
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
	}
	.arrow {
		display: inline-block;
		min-width: 1.1em;
		padding-left: 0.2em;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
