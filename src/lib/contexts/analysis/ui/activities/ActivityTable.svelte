<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ActivityListItemDto } from '../../application/queries/activity-calendar';
	import { formatLoad, formatMinutes } from './heat';

	/**
	 * Sortable activity table: date links to the detail page, missing values show `--` and
	 * sort last in either direction. Rows render in pages of 100 so a long history stays cheap.
	 */
	let { items, label }: { items: readonly ActivityListItemDto[]; label: string } = $props();

	const columns = [
		{ key: 'date', label: 'Date' },
		{ key: 'sport', label: 'Sport' },
		{ key: 'time', label: 'Time' },
		{ key: 'load', label: 'Load' }
	] as const;
	type SortKey = (typeof columns)[number]['key'];
	const PAGE = 100;

	let sortKey = $state<SortKey>('date');
	let descending = $state(true);
	let shown = $state(PAGE);

	$effect(() => {
		void items;
		shown = PAGE;
	});

	/** Typed sort value; null stays null so it can sort last. */
	function value(item: ActivityListItemDto, key: SortKey): string | number | null {
		switch (key) {
			case 'date':
				return item.recordedAt;
			case 'sport':
				return item.sportLabel;
			case 'time':
				return item.durationMinutes;
			case 'load':
				return item.tss;
		}
	}

	const rows = $derived(
		[...items].sort((a, b) => {
			const left = value(a, sortKey),
				right = value(b, sortKey);
			if (left === right) return 0;
			if (left == null) return 1;
			if (right == null) return -1;
			const order =
				typeof left === 'string'
					? left.localeCompare(String(right))
					: left > Number(right)
						? 1
						: -1;
			return descending ? -order : order;
		})
	);

	/** A new column starts with the largest or latest value; repeating reverses it. */
	function sort(key: SortKey) {
		if (key === sortKey) descending = !descending;
		else {
			sortKey = key;
			descending = key !== 'sport';
		}
	}

	const date = (time: number | null) =>
		time == null
			? 'Undated activity'
			: new Date(time).toLocaleString(undefined, {
					weekday: 'short',
					day: 'numeric',
					month: 'short',
					year: 'numeric',
					hour: '2-digit',
					minute: '2-digit'
				});
</script>

{#if items.length}
	<div class="scroll" role="region" aria-label={label}>
		<table>
			<caption class="visually-hidden">{label}</caption>
			<thead>
				<tr>
					{#each columns as column (column.key)}
						<th
							scope="col"
							class:num={column.key === 'time' || column.key === 'load'}
							aria-sort={sortKey === column.key
								? descending
									? 'descending'
									: 'ascending'
								: undefined}
						>
							<button type="button" onclick={() => sort(column.key)}>
								{column.label}
								<span aria-hidden="true">
									{sortKey === column.key ? (descending ? '▼' : '▲') : ''}
								</span>
							</button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each rows.slice(0, shown) as item (item.id)}
					<tr>
						<td>
							<a href={resolve('/activity/[id]', { id: item.id })}>{date(item.recordedAt)}</a>
							{#if item.simulated}<span class="tag">Simulated</span>{/if}
						</td>
						<td>{item.sportLabel}</td>
						<td class="num">{formatMinutes(item.durationMinutes)}</td>
						<td class="num">
							{formatLoad(
								item.tss
							)}{#if item.tss != null && item.loadMethod && item.loadMethod !== 'none'}
								<small> {item.loadMethod}</small>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if rows.length > shown}
		<button type="button" class="more" onclick={() => (shown += PAGE)}>
			Show more ({rows.length - shown} left)
		</button>
	{/if}
{:else}
	<p>No activities in this period.</p>
{/if}

<style>
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--color-border);
	}
	th button {
		background: none;
		color: inherit;
		border: 0;
		padding: 0.4rem 0;
		min-height: 44px;
	}
	.num {
		text-align: right;
	}
	small {
		color: var(--color-muted);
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
