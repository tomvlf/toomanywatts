<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatClock } from '$lib/shared-kernel/units';
	import { formatDate, formatNumber } from '$lib/shared-kernel/format';
	import type { ClimbAttemptDto } from '../../application/dto';
	import { messages } from '../messages';

	/** The table's words. */
	const m = messages();

	/**
	 * Sortable attempt ledger: date, duration and every measured output stay local.
	 * The date opens the activity the climb was ridden in.
	 * Null power, speed or HR remains `--`; null sorting always puts the missing row last.
	 */
	let { attempts }: { attempts: readonly ClimbAttemptDto[] } = $props();

	/** The columns with their names. */
	const columns = [
		{ key: 'date', label: m.stat_date },
		{ key: 'duration', label: m.stat_duration },
		{ key: 'power', label: m.avg_max_power },
		{ key: 'speed', label: m.avg_speed },
		{ key: 'vam', label: m.vam },
		{ key: 'hr', label: m.stat_hr }
	] as const;
	/** The columns that can be sorted. */
	type SortKey = (typeof columns)[number]['key'];
	/** The column the table is sorted by. */
	let sortKey = $state<SortKey>('date');
	/** Whether the largest comes first. */
	let descending = $state(true);

	/** A time as text; "--" when unknown. */
	const duration = (ms: number | null) => formatClock(ms === null ? null : ms / 1000);
	/** The average and highest power as text; "--" when unknown. */
	function power(attempt: ClimbAttemptDto) {
		if (attempt.avgPowerW == null && attempt.maxPowerW == null) return '--';
		const avg = attempt.avgPowerW == null ? '--' : `${Math.round(attempt.avgPowerW)} W`;
		const max = attempt.maxPowerW == null ? '--' : `${Math.round(attempt.maxPowerW)} W`;
		return `${avg} / ${max}`;
	}
	/** A speed in kilometres per hour; "--" when unknown. */
	function speed(value: number | null) {
		return value == null ? '--' : `${formatNumber(value * 3.6, 1, true)} km/h`;
	}
	/** Metres climbed in one hour (VAM); "--" when unknown. */
	function vam(value: number | null) {
		return value == null ? '--' : `${Math.round(value)} m/h`;
	}
	/** A heart rate as text; "--" when unknown. */
	function hr(value: number | null) {
		return value == null ? '--' : `${Math.round(value)} bpm`;
	}

	/** Return a typed numeric sort field while keeping null values at the end. */
	function value(attempt: ClimbAttemptDto, key: SortKey): number | null {
		switch (key) {
			case 'date':
				return attempt.dateMs;
			case 'duration':
				return attempt.durationMs;
			case 'power':
				return attempt.avgPowerW;
			case 'speed':
				return attempt.avgSpeedMps;
			case 'vam':
				return attempt.vamMPerHour;
			case 'hr':
				return attempt.avgHrBpm;
		}
	}
	/** The rows in the chosen order; missing values come last. */
	let rows = $derived.by(() =>
		[...attempts].sort((a, b) => {
			const left = value(a, sortKey);
			const right = value(b, sortKey);
			if (left === right) return 0;
			if (left == null) return 1;
			if (right == null) return -1;
			return (left > right ? 1 : -1) * (descending ? -1 : 1);
		})
	);

	/** Flip the active column; a new key begins ascending. */
	function sort(key: SortKey) {
		if (key === sortKey) descending = !descending;
		else {
			sortKey = key;
			descending = false;
		}
	}
</script>

<div class="table-wrap">
	<table aria-label={m.climb_attempts}>
		<thead>
			<tr>
				{#each columns as column (column.key)}
					<th
						aria-sort={sortKey === column.key
							? descending
								? 'descending'
								: 'ascending'
							: undefined}
					>
						<button type="button" onclick={() => sort(column.key)}>{column.label}</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as attempt (attempt.id)}
				<tr>
					<td>
						{#if attempt.activityId}
							<a href={resolve('/activity/[id]', { id: attempt.activityId })}>
								{attempt.dateMs == null ? m.open_activity : formatDate(attempt.dateMs)}
							</a>
						{:else}
							{formatDate(attempt.dateMs)}
						{/if}
					</td>
					<td>{duration(attempt.durationMs)}</td>
					<td>{power(attempt)}</td>
					<td>{speed(attempt.avgSpeedMps)}</td>
					<td>{vam(attempt.vamMPerHour)}</td>
					<td>{hr(attempt.avgHrBpm)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.6rem;
		text-align: left;
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
	}
	td a {
		display: inline-flex;
		align-items: center;
		min-height: 48px;
	}
	th button {
		min-height: 48px;
		border: none;
		background: none;
		color: inherit;
		padding: 0;
	}
</style>
