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
			Intervals.icu · {formatWhen(view.fetchedAt)}
		{:else}
			Intervals.icu · --
		{/if}
	</p>
	<button type="button" onclick={run} disabled={busy || !online}>
		{busy ? 'Loading…' : 'Refresh'}
	</button>
	{#if !online}<p>Offline</p>{/if}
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
