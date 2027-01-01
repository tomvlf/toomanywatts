<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import { resolve } from '$app/paths';
	import type { ActivityListItemDto } from '../../application/queries/activity-calendar';
	import SportIcon from '$lib/ui/SportIcon.svelte';
	import {
		DEFAULT_COLUMNS,
		LIST_START,
		PAGE_ROWS,
		activityTitle,
		columnTotals,
		drawMore,
		formatCell,
		rowsDrawn,
		rowsShown,
		sortActivities,
		visibleColumns,
		type Column,
		type ColumnKey,
		type ListPlace
	} from './activity-list';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * Sortable activity table: the title links to the detail page, missing values show `--`
	 * and sort last in either direction, and a totals row sums every measured value of all
	 * rows, shown or not. Rows come in pages of 100, the first screen of them at once. The page
	 * around it keeps `place`, so Back can return to it.
	 */
	let {
		items,
		label,
		columns = DEFAULT_COLUMNS,
		filters = '',
		place = $bindable(LIST_START)
	}: {
		/** The activities. */
		items: readonly ActivityListItemDto[];
		/** What the table is, for people who hear the page. */
		label: string;
		/** The columns to show. */
		columns?: readonly ColumnKey[];
		/** Names the filters that chose `items`; under other ones the list starts over. */
		filters?: string;
		/** How far the reader is in the table. */
		place?: ListPlace;
	} = $props();

	/** The column the table is sorted by. */
	const sortKey = $derived(place.sortKey);
	/** Whether the largest comes first. */
	const descending = $derived(place.descending);
	/** How many rows may be shown. */
	const shown = $derived(rowsShown(place, filters));
	/** How many rows are on the page now. */
	const drawn = $derived(rowsDrawn(place, filters, innerHeight));

	/** The columns that are shown. */
	const visible = $derived(visibleColumns(columns));
	/** The activities in the chosen order. */
	const rows = $derived(sortActivities(items, sortKey, descending));
	/** The totals under the columns. */
	const totals = $derived(columnTotals(items));
	// The rest of the list follows the first screen a few rows at a time, each its own task.
	$effect(() => {
		if (drawn >= Math.min(shown, rows.length)) return;
		const timer = setTimeout(() => (place = drawMore(place, filters, drawn)), 0);
		return () => clearTimeout(timer);
	});
	/** Whether there is a total to show. */
	const hasTotals = $derived(visible.some((column) => column.total));

	/** A new column starts with the largest or latest value; repeating reverses it. */
	function sort(key: ColumnKey) {
		place = {
			...place,
			sortKey: key,
			descending: key === sortKey ? !descending : key !== 'title',
			drawn: 0
		};
	}

	/** The words in one cell. */
	const numeric = (column: Column, item: ActivityListItemDto) => {
		const value = column.value(item);
		return formatCell(column.key, typeof value === 'number' ? value : null);
	};
</script>

{#if items.length}
	<div class="scroll" role="region" aria-label={label}>
		<table>
			<caption class="visually-hidden">{label}</caption>
			<thead>
				<tr>
					{#each visible as column (column.key)}
						<th
							scope="col"
							class={{ num: column.numeric }}
							aria-sort={sortKey === column.key
								? descending
									? 'descending'
									: 'ascending'
								: undefined}
						>
							<button type="button" onclick={() => sort(column.key)}>
								<span aria-hidden={column.label !== column.long}>{column.label}</span>
								{#if column.label !== column.long}
									<span class="visually-hidden">{column.long}</span>
								{/if}
								<span class="arrow" aria-hidden="true">
									{sortKey === column.key ? (descending ? '▼' : '▲') : '↕'}
								</span>
							</button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each rows.slice(0, drawn) as item (item.id)}
					<tr>
						{#each visible as column (column.key)}
							{#if column.key === 'date'}
								<td class="date">
									{#if item.recordedAt === null}
										{m.undated}
									{:else}
										<time
											datetime={new Date(item.recordedAt).toISOString()}
											aria-label={formatDateTime(item.recordedAt, 'weekdayDateLong')}
										>
											{formatDate(item.recordedAt)}
										</time>
									{/if}
								</td>
							{:else if column.key === 'title'}
								<td class="title">
									<div class="titled">
										<span class="icon">
											<SportIcon sport={item.sport} kind={item.kind} label={item.kindLabel} />
										</span>
										<a href={resolve('/activity/[id]', { id: item.id })}>{activityTitle(item)}</a>
										{#if item.simulated}<span class="tag">{m.simulated}</span>{/if}
										{#if item.typed}<span class="tag">{m.typed_in}</span>{/if}
									</div>
								</td>
							{:else}
								{const cell = $derived(numeric(column, item))}
								<td class="num">
									{cell.value}{#if cell.unit}<small> {cell.unit}</small>{/if}
									{#if column.key === 'load' && item.tss != null && item.loadMethod && item.loadMethod !== 'none'}
										<small class="method">{item.loadMethod}</small>
									{/if}
								</td>
							{/if}
						{/each}
					</tr>
				{/each}
			</tbody>
			{#if hasTotals}
				<tfoot>
					<tr>
						{#each visible as column, index (column.key)}
							{#if index === 0}
								<th scope="row">{m.total}</th>
							{:else if column.total}
								{const total = $derived(totals[column.key])}
								{const cell = $derived(formatCell(column.key, total?.sum ?? null, true))}
								<td class="num">
									{cell.value}{#if cell.unit}<small> {cell.unit}</small>{/if}
									{#if total && total.counted > 0 && total.counted < items.length}
										<small class="partial">{m.counted_of(total.counted, items.length)}</small>
									{/if}
								</td>
							{:else}
								<td></td>
							{/if}
						{/each}
					</tr>
				</tfoot>
			{/if}
		</table>
	</div>
	{#if rows.length > shown}
		<button
			type="button"
			class="more"
			onclick={() => (place = { ...place, filters, shown: shown + PAGE_ROWS })}
		>
			{m.show_more_left(rows.length - shown)}
		</button>
	{/if}
{:else}
	<p>{m.no_activities_period}</p>
{/if}

<style>
	/* Positioned, so the visually hidden labels stay inside the scroller, not the page. */
	.scroll {
		position: relative;
		overflow-x: auto;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		padding: 0.6rem 0.55rem;
		border-bottom: 1px solid var(--color-border);
		white-space: nowrap;
	}
	thead th {
		background: var(--color-surface-sunken);
		font-size: 0.8rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	th button {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		background: none;
		color: var(--color-text-strong);
		border: 0;
		padding: 0;
		min-height: 44px;
		font: inherit;
		letter-spacing: inherit;
		text-transform: inherit;
	}
	.num {
		text-align: right;
	}
	.num button {
		justify-content: end;
	}
	.arrow {
		color: var(--color-muted);
		font-size: 0.75rem;
	}
	tbody tr:hover {
		background: var(--color-surface-sunken);
	}
	.date {
		color: var(--color-muted);
	}
	.title {
		white-space: normal;
		min-width: 15rem;
	}
	/* The icon stays on the first line; only a long title wraps, inside its own box. */
	.titled {
		display: flex;
		align-items: center;
	}
	.titled a {
		min-width: 0;
	}
	.title a {
		font-weight: 600;
	}
	.icon {
		flex: none;
		display: inline-flex;
		margin-right: 0.5rem;
		color: var(--action);
	}
	small {
		color: var(--color-muted);
		font-size: 0.75em;
	}
	.method,
	.partial {
		display: block;
	}
	tfoot th,
	tfoot td {
		border-bottom: 0;
		font-weight: 600;
		background: var(--color-surface-sunken);
	}
	.tag {
		margin-left: 0.4rem;
		padding: 0 0.4rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.3rem;
		font-size: 0.85rem;
	}
	.more {
		margin-top: 0.75rem;
		min-height: 48px;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
