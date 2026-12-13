<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import { formatClock } from './viz/profile-chart';
	import { duration, profileRows, sortRows, type ProfileSortKey } from './viz/profile-table';

	/**
	 * The profile chart's accessible twin (DESIGN.md rules 1 and 6): the same segments as rows,
	 * sortable by start, duration, target and zone, with zones named rather than coloured.
	 */
	let { profile }: { profile: WorkoutProfileDto } = $props();

	const columns: readonly { key: ProfileSortKey | null; label: string }[] = [
		{ key: 'step', label: 'Start' },
		{ key: null, label: 'Phase' },
		{ key: 'seconds', label: 'Duration' },
		{ key: 'intensity', label: 'Target' },
		{ key: 'zoneNumber', label: 'Zone' }
	];
	let sortKey = $state<ProfileSortKey>('step');
	let descending = $state(false);
	const rows = $derived(sortRows(profileRows(profile), sortKey, descending));

	function sort(key: ProfileSortKey) {
		if (key === sortKey) descending = !descending;
		else {
			sortKey = key;
			// Hardest and longest first is the usual question; time order starts at the start.
			descending = key !== 'step';
		}
	}
</script>

{#if rows.length}
	<div class="table-wrap">
		<table>
			<caption class="sr-only">Workout steps, sortable by start, duration, target and zone</caption>
			<thead>
				<tr>
					{#each columns as column (column.label)}
						{#if column.key}
							{@const key = column.key}
							<th
								scope="col"
								aria-sort={sortKey === key ? (descending ? 'descending' : 'ascending') : undefined}
							>
								<button type="button" onclick={() => sort(key)}>
									{column.label}<span aria-hidden="true" class="arrow">
										{sortKey === key ? (descending ? '▼' : '▲') : ''}
									</span>
								</button>
							</th>
						{:else}
							<th scope="col">{column.label}</th>
						{/if}
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.step)}
					<tr>
						<td>{formatClock(row.start)}</td>
						<td>{row.phase}</td>
						<td>{duration(row.seconds)}</td>
						<td>{row.target}</td>
						<td>{row.zone}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p>This workout has no prescribed steps.</p>
{/if}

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
		text-align: left;
		white-space: nowrap;
		border-bottom: 1px solid #d6e0eb;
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
