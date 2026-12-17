<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { PlannedCalendar, PlannedView } from '../application/dto';

	/**
	 * Says how old the Intervals.icu copy is and fetches it again only when the athlete asks.
	 * The calendar never contacts Intervals.icu on its own.
	 */
	let {
		view,
		online,
		refresh
	}: {
		view: PlannedView | null;
		online: boolean;
		refresh: () => Promise<Result<PlannedCalendar>>;
	} = $props();

	let busy = $state(false);
	let error = $state('');

	const formatWhen = (at: number) =>
		new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	const formatDay = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});

	async function run() {
		busy = true;
		error = '';
		const result = await refresh();
		busy = false;
		if (!result.ok) error = result.error;
	}
</script>

<div class="bar">
	<p role="status">
		{#if view}
			Intervals.icu workouts from {formatDay(view.oldest)} to {formatDay(view.newest)}, fetched {formatWhen(
				view.fetchedAt
			)}. Read-only; the coach's plan does not use them.
		{:else}
			Intervals.icu workouts are not fetched yet.
		{/if}
	</p>
	<button type="button" onclick={run} disabled={busy || !online}>
		{busy ? 'Fetching...' : 'Refresh from Intervals.icu'}
	</button>
	{#if !online}<p>Refreshing needs a connection.</p>{/if}
	<p role="alert">{error}</p>
</div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1rem;
		margin-bottom: 1rem;
	}
	.bar p {
		margin: 0;
	}
	button {
		min-height: 44px;
	}
</style>
