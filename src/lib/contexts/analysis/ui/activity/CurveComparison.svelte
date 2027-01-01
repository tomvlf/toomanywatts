<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import { resolve } from '$app/paths';
	import { formatSpan } from '$lib/shared-kernel/units';
	import type { CurveRow } from '../../application/queries/activity-detail';
	import { curveTakeaway, ofBest } from './curve';
	import { messages } from '../messages';

	/**
	 * This activity's best powers beside the best of the weeks before, as one sortable table
	 * whose last column is the bar (DESIGN.md rules 1 and 6). Plain comparison, no badges: a
	 * duration with nothing earlier to compare shows `--`.
	 */
	let { rows, days }: { rows: readonly CurveRow[]; days: number } = $props();
	const m = messages();

	/** The columns that can be sorted. */
	type Column = 'seconds' | 'value' | 'best' | 'ofBest';
	/** The columns with their names. */
	const columns: readonly { key: Column; label: string }[] = $derived([
		{ key: 'seconds', label: m.stat_duration },
		{ key: 'value', label: m.this_activity },
		{ key: 'best', label: m.best_of_days(days) },
		{ key: 'ofBest', label: m.pct_of_best }
	]);
	/** The column the table is sorted by. */
	let column = $state<Column>('seconds');
	/** Whether the largest comes first. */
	let descending = $state(false);
	/** The value of a row in a column. */
	const pick = (row: CurveRow, key: Column) => (key === 'ofBest' ? ofBest(row) : row[key]);
	/** The rows in the chosen order; missing values come last. */
	const sorted = $derived(
		[...rows].sort((a, b) => {
			const left = pick(a, column);
			const right = pick(b, column);
			if (left === right) return a.seconds - b.seconds;
			if (left === null) return 1;
			if (right === null) return -1;
			return descending ? right - left : left - right;
		})
	);
	/** Sorts by a column, or turns the order around. */
	function sort(next: Column) {
		if (next === column) descending = !descending;
		else {
			column = next;
			descending = next !== 'seconds';
		}
	}
	/** Bars share one scale: 100% of the best fills a third of the cell's track. */
	const bar = (percent: number) => Math.min(100, (percent / 150) * 100);
</script>

<section aria-labelledby="curve-heading">
	<h2 id="curve-heading">{m.against_recent_best}</h2>
	<p>{curveTakeaway(rows, days)}</p>
	<div class="table-wrap">
		<table>
			<caption class="sr-only">
				{m.curve_caption(days)}
			</caption>
			<thead>
				<tr>
					{#each columns as { key, label } (key)}
						<th
							scope="col"
							aria-sort={column === key ? (descending ? 'descending' : 'ascending') : undefined}
						>
							<button type="button" onclick={() => sort(key)}>{label}</button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each sorted as row (row.seconds)}
					{const percent = $derived(ofBest(row))}
					<tr>
						<th scope="row">{formatSpan(row.seconds)}</th>
						<td>{Math.round(row.value)} W</td>
						<td>
							{#if row.best === null || row.bestId === null}--{:else}
								{Math.round(row.best)} W
								<a class="when" href={resolve('/activity/[id]', { id: row.bestId })}>
									{row.bestAt === null ? m.that_ride : formatDate(row.bestAt)}
								</a>
							{/if}
						</td>
						<td class="share">
							{#if percent === null}--{:else}
								<div class="meter">
									<span class="track" aria-hidden="true">
										<span class="bar" style:inline-size="{bar(percent)}%"></span>
									</span>
									<span class="value">{percent}%</span>
								</div>
							{/if}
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
	.when {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-inline-start: 0.35rem;
		font-size: 0.875rem;
	}
	.share {
		inline-size: 35%;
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
