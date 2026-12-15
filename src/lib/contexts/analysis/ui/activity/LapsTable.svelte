<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { RunStep, WorkoutLap } from '../../../riding/application/dto';
	import type { LapStats } from '../../application/queries/activity-streams';
	import { lapRows, lapsTakeaway, type LapRow, type PreviousLaps } from './laps';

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
		previous = null
	}: {
		name: string | null;
		/** The FTP the ride used, to show percent prescriptions in watts. */
		ftp: number | null;
		laps: readonly WorkoutLap[];
		steps: readonly RunStep[] | null;
		/** Null when the ride was saved before per-sample steps were kept. */
		stats: readonly (LapStats | null)[] | null;
		problem: string | null;
		/**
		 * The newest earlier ride of the same workout, for a "Last time" column; `error` when
		 * its step averages could not be computed.
		 */
		previous?: (PreviousLaps & { id: string; when: string; error: string | null }) | null;
	} = $props();

	type Column = 'order' | 'ridden' | 'target' | 'power' | 'before' | 'ofTarget' | 'hr' | 'cadence';
	const columns: readonly { key: Column; label: string }[] = $derived([
		{ key: 'order', label: 'Step' },
		{ key: 'ridden', label: 'Ridden' },
		{ key: 'target', label: 'Target' },
		{ key: 'power', label: 'Power' },
		...(previous ? [{ key: 'before' as const, label: 'Last time' }] : []),
		{ key: 'ofTarget', label: '% of target' },
		{ key: 'hr', label: 'Heart rate' },
		{ key: 'cadence', label: 'Cadence' }
	]);
	let column = $state<Column>('order');
	let descending = $state(false);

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
	function sort(next: Column) {
		if (next === column) descending = !descending;
		else {
			column = next;
			descending = next !== 'order';
		}
	}
	const statusLabel: Record<LapRow['status'], string> = {
		completed: 'Completed',
		skipped: 'Skipped',
		unfinished: 'Unfinished'
	};
	const unit = (value: number | null, suffix: string) =>
		value === null ? '--' : `${value}${suffix}`;
</script>

<section aria-labelledby="laps-heading">
	<h2 id="laps-heading">How the workout went</h2>
	<p>
		{name ?? 'A workout no longer on this device'}: {lapsTakeaway(laps, stats, steps)}
	</p>
	{#if problem}<p class="muted">The prescribed steps are unavailable: {problem}</p>{/if}
	{#if stats === null}
		<p class="muted">
			This ride was saved before the app kept which step each second belonged to, so the step
			averages show --.
		</p>
	{/if}
	<div class="table-wrap">
		<table>
			<caption class="sr-only">
				Workout steps in ride order, sortable by every numeric column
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
					<th scope="col">Prescribed</th>
					<th scope="col">Status</th>
				</tr>
			</thead>
			<tbody>
				{#each sorted as row (row.key)}
					<tr class:work={row.work}>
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
						<td>{unit(row.cadence, ' rpm')}</td>
						<td class="muted">{row.prescribed}</td>
						<td>{statusLabel[row.status]}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if previous}
		<p class="muted">
			Last time is the average power of the same step on your previous ride of this workout,
			<a href={resolve('/activity/[id]', { id: previous.id })}>{previous.when}</a>.
			{#if previous.error}It shows -- because its samples could not be read: {previous.error}
			{:else if previous.stats === null}It shows -- because that ride was saved before the app kept
				which step each second belonged to.{/if}
		</p>
	{/if}
	<p class="muted">
		Target is the mean prescribed power over the seconds ridden, with any intensity change you made.
	</p>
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
