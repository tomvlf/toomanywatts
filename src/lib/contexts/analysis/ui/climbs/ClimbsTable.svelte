<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ClimbSummaryDto } from '../../application/dto';
	import { categoryColor, gradeColor, metres, percent, clock } from './palette';

	/**
	 * Overview result table: one row per climb, with grade-band text/colour, category,
	 * distance/gain/grade, recurring count and best time. Every column is sortable and
	 * the name links to the detail route; null times stay honest with `--`.
	 */
	let { climbs }: { climbs: ClimbSummaryDto[] } = $props();

	const columns = [
		{ key: 'name', label: 'Name' },
		{ key: 'category', label: 'Category' },
		{ key: 'distance', label: 'Distance' },
		{ key: 'gain', label: 'Gain' },
		{ key: 'avgGrade', label: 'Avg grade' },
		{ key: 'timesClimbed', label: 'Times climbed' },
		{ key: 'bestTime', label: 'Best time' }
	] as const;
	type SortKey = (typeof columns)[number]['key'];

	let sortKey = $state<SortKey>('distance');
	let descending = $state(true);
	const PAGE = 100;
	let shown = $state(PAGE);

	/** Reset the visible window when filters replace the climb list; never mount thousands of rows. */
	$effect(() => {
		void climbs;
		shown = PAGE;
	});

	/** Category ranking keeps HC through Cat 4 ahead of uncategorized climbs. */
	function categoryRank(category: ClimbSummaryDto['category']): number {
		return { HC: 0, 'Cat 1': 1, 'Cat 2': 2, 'Cat 3': 3, 'Cat 4': 4, null: 5 }[category ?? 'null'];
	}

	/** Return the typed sort value; null measurements sort last in either direction. */
	function value(climb: ClimbSummaryDto, key: SortKey): string | number | null {
		switch (key) {
			case 'name':
				return climb.name;
			case 'category':
				return categoryRank(climb.category);
			case 'distance':
				return climb.distanceM;
			case 'gain':
				return climb.gainM;
			case 'avgGrade':
				return climb.avgGrade;
			case 'timesClimbed':
				return climb.timesClimbed;
			case 'bestTime':
				return climb.bestTimeMs;
		}
	}

	let rows = $derived.by(() =>
		[...climbs].sort((a, b) => {
			const left = value(a, sortKey);
			const right = value(b, sortKey);
			if (left === right) return 0;
			if (left == null) return 1;
			if (right == null) return -1;
			if (typeof left === 'string' && typeof right === 'string')
				return left.localeCompare(right) * (descending ? -1 : 1);
			return ((left as number) > (right as number) ? 1 : -1) * (descending ? -1 : 1);
		})
	);

	/** A new column starts ascending; repeated headers reverse it. */
	function sort(key: SortKey) {
		if (key === sortKey) descending = !descending;
		else {
			sortKey = key;
			descending = false;
		}
	}
</script>

{#if climbs.length}
	<div class="table-wrap">
		<table>
			<caption class="sr-only">Detected climbs, sortable by the result columns</caption>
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
				{#each rows.slice(0, shown) as climb (climb.id)}
					<tr>
						<td>
							<a href={resolve('/climbs/[id]', { id: climb.id })}>{climb.name}</a>
						</td>
						<td>
							{#if climb.category}
								<span class="badge" style="background: {categoryColor(climb.category)}">
									{climb.category}
								</span>
							{:else}
								<span class="badge none">Uncategorized</span>
							{/if}
						</td>
						<td>{metres(climb.distanceM)}</td>
						<td>{metres(climb.gainM)}</td>
						<td>
							<span class="grade" style="--grade: {gradeColor(climb.avgGrade)}">
								{percent(climb.avgGrade)}
							</span>
						</td>
						<td>{climb.timesClimbed}</td>
						<td>{climb.bestTimeMs === null ? '--' : clock(climb.bestTimeMs)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if rows.length > shown}
		<button type="button" class="more" onclick={() => (shown += PAGE)}>
			Show {Math.min(PAGE, rows.length - shown)} more climbs
		</button>
	{/if}
{:else}
	<p>No climb results match. Clear or change the active filters.</p>
{/if}

<style>
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th,
	td {
		padding: 0.35rem 0.6rem;
		text-align: left;
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
	}
	th button {
		min-height: 48px;
		padding: 0 0.25rem;
		border: none;
		background: none;
		color: inherit;
	}
	td a {
		min-height: 48px;
	}
	.badge {
		display: inline-block;
		color: var(--color-on-action);
		padding: 0.2rem 0.45rem;
		border-radius: 0.4rem;
	}
	.badge.none {
		background: var(--color-neutral-fill);
	}
	.grade {
		display: inline-block;
		min-width: 4.5rem;
		padding: 0.2rem 0.45rem;
		border-inline-start: 0.35rem solid var(--grade);
		font-variant-numeric: tabular-nums;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	.more {
		margin-top: 1rem;
		min-height: 48px;
	}
</style>
