<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock, formatSpan } from '$lib/shared-kernel/units';
	import type { Split } from '../../application/queries/activity-streams';
	import { messages } from '../messages';

	/**
	 * The timeline's data as fixed splits of the session clock (DESIGN.md rules 1 and 6), for
	 * activities that did not follow a workout. Windows with no recording (long pauses) are
	 * left out; a sensor that was not connected shows `--`. A sport that does not measure
	 * power (a run) gets no power columns at all, rather than a column of `--`.
	 */
	let {
		length,
		rows,
		power = true,
		strokes = false
	}: {
		/** The seconds in one split. */
		length: number;
		/** The splits, first to last. */
		rows: readonly Split[];
		/** Whether this sport measures power. */
		power?: boolean;
		/** Whether the cadence counts strokes, as in rowing. */
		strokes?: boolean;
	} = $props();
	const m = messages();

	/** The columns that can be sorted. */
	type Column = 'from' | 'seconds' | 'avgPower' | 'maxPower' | 'avgHr' | 'avgCadence';
	/** All columns with their names and units. */
	const all: readonly { key: Column; label: string; unit: string }[] = $derived([
		{ key: 'from', label: m.split, unit: '' },
		{ key: 'seconds', label: m.recorded, unit: '' },
		{ key: 'avgPower', label: m.stat_power, unit: ' W' },
		{ key: 'maxPower', label: m.max_power, unit: ' W' },
		{ key: 'avgHr', label: m.stat_heart_rate, unit: ' bpm' },
		strokes
			? { key: 'avgCadence', label: m.stat_stroke_rate, unit: ' spm' }
			: { key: 'avgCadence', label: m.stat_cadence, unit: ' rpm' }
	]);
	/** The columns that fit this sport. */
	const columns = $derived(
		power ? all : all.filter(({ key }) => key !== 'avgPower' && key !== 'maxPower')
	);
	/** The column the table is sorted by. */
	let column = $state<Column>('from');
	/** Whether the largest comes first. */
	let descending = $state(false);

	/** The value of a row in a column. */
	const pick = (row: Split, key: Column): number | null =>
		key === 'from' ? row.from : row.stats[key];
	/** The rows in the chosen order; missing values come last. */
	const sorted = $derived(
		[...rows].sort((a, b) => {
			const left = pick(a, column);
			const right = pick(b, column);
			if (left === right) return a.from - b.from;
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
			descending = next !== 'from';
		}
	}
	/** A value as text; "--" when unknown. */
	const value = (row: Split, key: Column, unit: string) => {
		const found = pick(row, key);
		return found === null ? '--' : `${Math.round(found)}${unit}`;
	};
</script>

<section aria-labelledby="splits-heading">
	<h2 id="splits-heading">{m.splits}</h2>
	<div class="table-wrap">
		<table>
			<caption class="sr-only">{m.splits_caption(formatSpan(length))}</caption>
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
				{#each sorted as row (row.from)}
					<tr>
						<th scope="row">{formatClock(row.from)}–{formatClock(row.to)}</th>
						<td>{formatClock(row.stats.seconds)}</td>
						{#each columns.slice(2) as { key, unit } (key)}
							<td>{value(row, key, unit)}</td>
						{/each}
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
	tbody th {
		text-align: left;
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
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
