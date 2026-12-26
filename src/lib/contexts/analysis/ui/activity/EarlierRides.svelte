<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { resolve } from '$app/paths';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { EarlierRide } from '../../application/queries/activity-detail';

	/**
	 * This ride beside the earlier rides of the same workout, newest first, from stored
	 * summaries (DESIGN.md rule 1's table). Each earlier ride links to its own page; a value
	 * the summary lacks shows `--`.
	 */
	let {
		rides,
		current,
		limit
	}: {
		/** The earlier rides, newest first. */
		rides: readonly EarlierRide[];
		/** The time and training load of this ride. */
		current: Readonly<{ activeSeconds: number | null; tss: number | null }>;
		/** How many earlier rides are listed at most. */
		limit: number;
	} = $props();

	/** The training load as text; "--" when unknown. */
	const tss = (value: number | null) => (value === null ? '--' : `${Math.round(value)}`);
	/** The time as text; "--" when unknown. */
	const time = (seconds: number | null) => (seconds === null ? '--' : formatClock(seconds));
	/** How many earlier rides there are, in words. */
	const takeaway = $derived(
		rides.length === 0
			? 'This is the first ride of this workout saved on this device.'
			: `${rides.length === limit ? `The ${limit} newest` : rides.length === 1 ? 'One' : `${rides.length}`} earlier ${rides.length === 1 ? 'ride' : 'rides'} of this workout saved on this device.`
	);
</script>

<section aria-labelledby="earlier-heading">
	<h2 id="earlier-heading">Same workout before</h2>
	<p>{takeaway}</p>
	{#if rides.length}
		<div class="table-wrap">
			<table>
				<caption class="sr-only">
					This ride and earlier rides of the same workout, newest first
				</caption>
				<thead>
					<tr>
						<th scope="col">Ride</th>
						<th scope="col">Time</th>
						<th scope="col">TSS</th>
					</tr>
				</thead>
				<tbody>
					<tr class="current">
						<th scope="row">This ride</th>
						<td>{time(current.activeSeconds)}</td>
						<td>{tss(current.tss)}</td>
					</tr>
					{#each rides as ride (ride.id)}
						<tr>
							<th scope="row">
								<a href={resolve('/activity/[id]', { id: ride.id })}>
									{formatDateTime(ride.recordedAt, 'weekdayDate')}
								</a>
							</th>
							<td>{time(ride.activeSeconds)}</td>
							<td>{tss(ride.tss)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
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
	thead th:first-child,
	tbody th {
		text-align: left;
		font-weight: 500;
	}
	tr.current th {
		font-weight: 750;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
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
