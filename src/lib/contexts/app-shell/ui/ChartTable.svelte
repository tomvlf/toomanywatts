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
		data: ChartColumns;
		labels: readonly string[];
		time?: boolean;
		caption: string;
	} = $props();

	let open = $state(false);
	// Newest or longest first: the latest day is usually the question.
	let sort = $state<ChartSort>({ column: -1, descending: true });
	const count = $derived(chartRows(data).length);
	const rows = $derived(open ? sortChartRows(chartRows(data), sort) : []);
	const headers = $derived([time ? 'Date' : 'Duration', ...labels]);

	function by(column: number) {
		sort =
			sort.column === column
				? { column, descending: !sort.descending }
				: { column, descending: true };
	}
</script>

<details bind:open>
	<summary>Show the data as a table ({count} {count === 1 ? 'row' : 'rows'})</summary>
	{#if open}
		<div class="table-wrap">
			<table>
				<caption class="sr-only">{caption}, sortable by every column</caption>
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
		display: flex;
		align-items: center;
		min-height: 44px;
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
