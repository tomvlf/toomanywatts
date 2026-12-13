<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { StoredClimb, TrackProfile } from '../../application/dto';
	import { categoryColor, km, metres, percent } from './palette';

	/**
	 * Sortable climb table: every header is a button that flips the sort, and the
	 * steepest windows show their grade and where along the climb they sit.
	 */
	let { climbs, profile }: { climbs: StoredClimb[]; profile: TrackProfile | null } = $props();

	type Row = { climb: StoredClimb; startKm: number; endKm: number };
	const columns = [
		{ key: 'startKm', label: 'Start' },
		{ key: 'endKm', label: 'End' },
		{ key: 'lengthM', label: 'Length' },
		{ key: 'net', label: 'Gain' },
		{ key: 'avgGrade', label: 'Avg grade' },
		{ key: 'steepest100', label: 'Steepest 100 m' },
		{ key: 'steepest500', label: 'Steepest 500 m' },
		{ key: 'steepest1000', label: 'Steepest 1 km' },
		{ key: 'fiets', label: 'FIETS' },
		{ key: 'category', label: 'Category' }
	] as const;
	type SortKey = (typeof columns)[number]['key'];

	let sortKey = $state<SortKey>('startKm');
	let descending = $state(false);

	/** Sort value of a row, typed per key; null sorts last either way. */
	function value(row: Row, key: SortKey): number | string | null {
		switch (key) {
			case 'startKm':
				return row.startKm;
			case 'endKm':
				return row.endKm;
			case 'lengthM':
				return row.climb.lengthM;
			case 'net':
				return rise(row.climb);
			case 'avgGrade':
				return row.climb.avgGrade;
			case 'fiets':
				return row.climb.fiets;
			case 'category':
				return row.climb.category;
			case 'steepest100':
				return row.climb.steepest100?.grade ?? null;
			case 'steepest500':
				return row.climb.steepest500?.grade ?? null;
			case 'steepest1000':
				return row.climb.steepest1000?.grade ?? null;
		}
	}

	/** Net rise of a climb: cumulative up minus cumulative down telescopes to it. */
	function rise(climb: StoredClimb) {
		return climb.gain - climb.loss;
	}

	let rows = $derived.by(() => {
		const positions = new Map((profile?.climbs ?? []).map((climb) => [climb.id, climb]));
		const table: Row[] = climbs.map((climb) => ({
			climb,
			startKm: positions.get(climb.id)?.startM ?? 0,
			endKm: positions.get(climb.id)?.endM ?? 0
		}));
		return table.sort((a, b) => {
			const left = value(a, sortKey);
			const right = value(b, sortKey);
			if (left === right) return 0;
			if (left == null) return 1;
			if (right == null) return -1;
			return (left > right ? 1 : -1) * (descending ? -1 : 1);
		});
	});

	/** Flip between ascending and descending; a new key always starts ascending. */
	function sort(key: SortKey) {
		if (key === sortKey) descending = !descending;
		else {
			sortKey = key;
			descending = false;
		}
	}

	/** Steepest-stretch cell text: its grade and where along the climb it sits. */
	function steepest(at: { grade: number; startM: number } | null) {
		return at ? `${percent(at.grade)} at ${km(at.startM)}` : '--';
	}
</script>

<div class="table-wrap">
	<table>
		<caption class="sr-only">
			Detected climbs of the selected track, sortable by every column
		</caption>
		<thead>
			<tr>
				{#each columns as column (column.key)}<th
						aria-sort={sortKey === column.key
							? descending
								? 'descending'
								: 'ascending'
							: undefined}
					>
						<button onclick={() => sort(column.key)}>{column.label}</button>
					</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.climb.id)}
				<tr>
					<td>{km(row.startKm)}</td>
					<td>{km(row.endKm)}</td>
					<td>{metres(row.climb.lengthM)}</td>
					<td>{metres(rise(row.climb))}</td>
					<td>{percent(row.climb.avgGrade)}</td>
					<td>{steepest(row.climb.steepest100)}</td>
					<td>{steepest(row.climb.steepest500)}</td>
					<td>{steepest(row.climb.steepest1000)}</td>
					<td>{row.climb.fiets.toFixed(1)}</td>
					<td>
						{#if row.climb.category}<span
								class="badge"
								style="background: {categoryColor(row.climb.category)}"
							>
								{row.climb.category}
							</span>{:else}<span class="badge none">Uncategorized</span>{/if}
					</td>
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
		border-collapse: collapse;
		font-size: 0.9rem;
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
		border: none;
		background: none;
		padding: 0;
		min-height: 16px;
		cursor: pointer;
	}
	.badge {
		display: inline-block;
		color: white;
		padding: 0.05rem 0.4rem;
		border-radius: 0.4rem;
	}
	.badge.none {
		background: #6b7280;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
