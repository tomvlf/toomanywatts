<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { RunStep, WorkoutLap } from '../../../riding/application/dto';
	import type { LapStats } from '../../application/queries/activity-streams';
	import { lapRows, lapsTakeaway, type LapRow, type PreviousLaps } from './laps';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * How a structured workout went, one row per lap in ride order (DESIGN.md rule 1's table):
	 * the prescription, the time ridden and the measured averages. Every numeric column sorts;
	 * a measurement that does not exist shows `--`.
	 */
	let {
		name,
		laps,
		steps,
		stats,
		ftp,
		problem,
		previous = null,
		strokes = false
	}: {
		/** The name of the workout; null when unknown. */
		name: string | null;
		/** The FTP the ride used, to show percent prescriptions in watts. */
		ftp: number | null;
		/** The steps as they were ridden. */
		laps: readonly WorkoutLap[];
		/** The steps of the workout; null when it no longer exists. */
		steps: readonly RunStep[] | null;
		/** Null when the ride was saved before per-sample steps were kept. */
		stats: readonly (LapStats | null)[] | null;
		/** What could not be read, in words; null when all is well. */
		problem: string | null;
		/**
		 * The newest earlier ride of the same workout, for a "Last time" column; `error` when
		 * its step averages could not be computed.
		 */
		previous?: (PreviousLaps & { id: string; when: string; error: string | null }) | null;
		/** Whether the cadence counts strokes, as in rowing. */
		strokes?: boolean;
	} = $props();

	/** The columns that can be sorted. */
	type Column = 'order' | 'ridden' | 'target' | 'power' | 'before' | 'ofTarget' | 'hr' | 'cadence';
	/** The columns with their names. */
	const columns: readonly { key: Column; label: string }[] = $derived([
		{ key: 'order', label: m.col_step },
		{ key: 'ridden', label: m.ridden },
		{ key: 'target', label: m.stat_target },
		{ key: 'power', label: m.stat_power },
		...(previous ? [{ key: 'before' as const, label: m.last_time }] : []),
		{ key: 'ofTarget', label: m.pct_of_target },
		{ key: 'hr', label: m.stat_heart_rate },
		{ key: 'cadence', label: strokes ? m.stat_stroke_rate : m.stat_cadence }
	]);
	/** The column the table is sorted by. */
	let column = $state<Column>('order');
	/** Whether the largest comes first. */
	let descending = $state(false);

	/** The rows of the table. */
	const rows = $derived(lapRows(laps, steps, stats, ftp, previous));
	/** Missing values sort last in either direction. */
	const sorted = $derived(
		[...rows].sort((a, b) => {
			const left = a[column];
			const right = b[column];
			if (left === right) return a.order - b.order;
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
			descending = next !== 'order';
		}
	}
	/** How each step ended, in words. */
	const statusLabel: Record<LapRow['status'], string> = {
		completed: m.status_completed,
		skipped: m.skipped,
		unfinished: m.unfinished
	};
	/** A number with its unit; "--" when unknown. */
	const unit = (value: number | null, suffix: string) =>
		value === null ? '--' : `${value}${suffix}`;
</script>

<section aria-labelledby="laps-heading">
	<h2 id="laps-heading">{m.how_the_workout_went}</h2>
	<p>
		{name ?? '--'}: {lapsTakeaway(laps, stats, steps)}
	</p>
	{#if problem}<p class="muted">{phrase(problem)}</p>{/if}
	<div class="table-wrap">
		<table>
			<caption class="sr-only">
				{m.laps_caption}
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
					<th scope="col">{m.prescribed}</th>
					<th scope="col">{m.status}</th>
				</tr>
			</thead>
			<tbody>
				{#each sorted as row (row.key)}
					<tr class={{ work: row.work }}>
						<th scope="row">{row.step}</th>
						<td>
							{formatClock(row.ridden)}{#if row.extendedBy}<span class="muted">
									(+{formatClock(row.extendedBy)})
								</span>{/if}
						</td>
						<td>{unit(row.target, ' W')}</td>
						<td>{unit(row.power, ' W')}</td>
						{#if previous}<td>{unit(row.before, ' W')}</td>{/if}
						<td>{unit(row.ofTarget, '%')}</td>
						<td>{unit(row.hr, ' bpm')}</td>
						<td>{unit(row.cadence, strokes ? ' spm' : ' rpm')}</td>
						<td class="muted">{row.prescribed}</td>
						<td>{statusLabel[row.status]}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if previous}
		<p class="muted">
			{m.last_time}: <a href={resolve('/activity/[id]', { id: previous.id })}>{previous.when}</a>
			{#if previous.error}· {phrase(previous.error)}{/if}
		</p>
	{/if}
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
	tbody th,
	td:nth-last-child(-n + 2) {
		text-align: left;
	}
	tr.work th {
		font-weight: 750;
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
	.muted {
		color: var(--color-muted);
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
