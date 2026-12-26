<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { kindLabel } from '$lib/contexts/coaching/application/queries/coach-road';
	import { hours } from '$lib/shared-kernel/format';
	import type { QuickWorkout } from '$lib/contexts/coaching/application/queries/quick-workouts';
	import { sportLabel } from '$lib/contexts/coaching/application/dto';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { weekdayLong } from './format';

	/**
	 * The Add sheet: the few catalog workouts a free day offers — an easy ride, a hard ride,
	 * an easy run — each a button with its time and its kind.
	 */
	let {
		open = $bindable(false),
		day,
		today,
		rows,
		saving,
		onpick
	}: {
		/** Whether the sheet is open. */
		open?: boolean;
		/** The free day the workout is added to. */
		day: string;
		/** Today. */
		today: string;
		/** Null while the rows are still read. */
		rows: readonly QuickWorkout[] | null;
		/** A save is in flight; the pressed button stays disabled until it ends. */
		saving: boolean;
		/** Called with the chosen workout. */
		onpick: (row: QuickWorkout) => void;
	} = $props();

	/** The title: "Add to today", or the name of the day. */
	const title = $derived(day === today ? 'Add to today' : `Add to ${weekdayLong(day)}`);
</script>

<Sheet {title} bind:open>
	{#if rows == null}
		<p class="loading" role="status">Loading…</p>
	{:else}
		<ul class="rows">
			{#each rows as row (row.workout.id)}
				<li>
					<button type="button" disabled={saving} onclick={() => onpick(row)}>
						<b>{hours(row.workout.minutes)}</b>
						<span>{kindLabel(row.intensity, row.sport, sportLabel)}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</Sheet>

<style>
	.loading {
		margin: 0;
		max-width: none;
		color: var(--color-muted);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows button {
		display: grid;
		grid-template-columns: 5.5rem minmax(0, 1fr);
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 56px;
		padding: 0.4rem 0;
		border: 0;
		border-bottom: 1px solid var(--color-border-soft);
		border-radius: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.rows li:last-child button {
		border-bottom: 0;
	}
	.rows button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.rows b {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
</style>
