<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { StoredClimb, SteepestWindow } from '../../application/dto';
	import { km, percent } from './palette';

	/**
	 * Steepest fixed windows with their position inside the climb. It is the accessible
	 * companion to the profile bracket and explicitly renders `--` when the climb is too
	 * short or the window was not measured.
	 */
	let { climb }: { climb: StoredClimb } = $props();

	/** The three stretches with their names. */
	let windows = $derived<readonly Readonly<{ label: string; value: SteepestWindow | null }>[]>([
		{ label: 'Steepest 100 m', value: climb.steepest100 },
		{ label: 'Steepest 500 m', value: climb.steepest500 },
		{ label: 'Steepest 1 km', value: climb.steepest1000 }
	]);
</script>

<section aria-labelledby="steepest-heading">
	<h2 id="steepest-heading">Steepest windows</h2>
	<div class="table-wrap">
		<table aria-label="Steepest climb windows">
			<thead>
				<tr>
					<th scope="col">Window</th>
					<th scope="col">Grade</th>
					<th scope="col">Position</th>
				</tr>
			</thead>
			<tbody>
				{#each windows as window (window.label)}
					<tr>
						<th scope="row">{window.label}</th>
						<td>{window.value ? percent(window.value.grade) : '--'}</td>
						<td>
							{window.value ? `${km(window.value.startM)}-${km(window.value.endM)}` : '--'}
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
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: 0.6rem;
		text-align: left;
		border-bottom: 1px solid var(--color-border);
		font-variant-numeric: tabular-nums;
	}
	section {
		margin-top: 1.5rem;
	}
</style>
