<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Today against the other day as a tug of war: each number pulls the edge its own way.
	import { tugOfWar } from './road';
	import type { Row } from './words';

	let { rows, other }: { rows: readonly Row[]; other: string } = $props();
	let w = $state(0);
	let h = $state(0);
	const edge = $derived(
		w > 0
			? tugOfWar(
					rows.map(({ by }) => by),
					w,
					h
				)
			: ''
	);
	/** The names stay clear of the numbers. */
	const near = (by: number) => Math.min(15, Math.max(-15, by));
</script>

<div class="pull" bind:clientWidth={w} bind:clientHeight={h}>
	<svg viewBox="0 0 {w} {h}" aria-hidden="true"><path d={edge} /></svg>
	<table>
		<caption class="visually-hidden">You today and {other.toLowerCase()}</caption>
		<thead class="visually-hidden">
			<tr>
				<th scope="col">Today</th>
				<th scope="col">Number</th>
				<th scope="col">{other}</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as { name, now, then, won, by } (name)}
				<tr>
					<td class:won={won === 'now'}>
						{now}{#if won === 'now'}<span class="visually-hidden">, better</span>{/if}
					</td>
					<th scope="row"><span style:--by="{near(by)}%">{name}</span></th>
					<td class:won={won === 'then'}>
						{then}{#if won === 'then'}<span class="visually-hidden">, better</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.pull {
		position: relative;
		flex: 1;
		display: flex;
		background: var(--time-then);
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	path {
		fill: var(--time-now);
	}
	table,
	tbody {
		flex: 1;
		display: grid;
		grid-auto-rows: 1fr;
	}
	table {
		position: relative;
		margin: 0;
	}
	/* The table fills the edge exactly: a row is as tall as its bend. */
	tr {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-inline: var(--pad);
		border: 0;
		background: none;
		font-size: 1.25rem;
		font-variant-numeric: tabular-nums;
	}
	td,
	th {
		padding: 0;
		border: 0;
		background: none;
	}
	td {
		color: var(--time-then-ink);
		font-weight: 500;
	}
	td:first-child {
		color: var(--time-now-ink);
	}
	.won {
		font-size: 1.625rem;
		font-weight: 800;
	}
	th {
		position: absolute;
		inset-inline: 0;
		display: grid;
		justify-items: center;
		pointer-events: none;
	}
	th span {
		position: relative;
		left: var(--by);
		padding: 0.3rem 0.8rem;
		border-radius: 99px;
		background: var(--time-then-ink);
		color: var(--time-then);
		font-size: 0.9375rem;
		font-weight: 650;
		white-space: nowrap;
	}
	@container time (min-width: 43.25rem) {
		tr {
			font-size: 1.875rem;
		}
		.won {
			font-size: 2.5rem;
		}
		th span {
			font-size: 1.125rem;
		}
	}
	@media (max-height: 700px) {
		tr {
			font-size: 1.125rem;
		}
		.won {
			font-size: 1.375rem;
			line-height: 1.1;
		}
		th span {
			padding-block: 0.1rem;
			font-size: 0.9375rem;
		}
	}
</style>
