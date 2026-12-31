<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { RoadDay } from '../../application/queries/coach-road';
	import { formatDate, hours } from '$lib/shared-kernel/format';
	import { messages } from '../messages';

	/** A past day whose session has no recording: import it, or say it was missed. */
	let {
		day = $bindable(null),
		onimport,
		onmissed
	}: {
		/** Null closes the sheet. */
		day: RoadDay | null;
		/** Called to import the activity. */
		onimport: () => void;
		/** Left out for a plan that never marks a session missed. */
		onmissed?: () => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	// The sheet slides out with its words still on it.
	let shown = $state.raw<RoadDay | null>(null);
	$effect.pre(() => {
		if (day) shown = day;
	});
	/** The session of that day. */
	const session = $derived(shown?.session ?? null);
	/** The name of that day. */
	const weekday = $derived(shown ? formatDate(shown.date, 'weekday') : '');
</script>

<Sheet title={weekday} bind:open={() => day !== null, (open) => !open && (day = null)}>
	{#if session}
		<p class="workout">
			<b>{session.title ?? m.kind_sport(session.kind, session.sport)}</b>
			{hours(session.minutes)}
		</p>
		<p>{m.nothing_recorded}</p>
		<div class="act">
			<button type="button" class="go" onclick={onimport}>
				{m.import_sport(m.noun(session.sport))}
			</button>
			{#if onmissed}<button type="button" class="go quiet" onclick={onmissed}>
					{m.i_missed_it}
				</button>{/if}
		</div>
	{/if}
</Sheet>

<style>
	p {
		margin: 0 0 0.5rem;
		font-size: 1.0625rem;
	}
	.workout {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.25rem 1rem;
		font-variant-numeric: tabular-nums;
	}
	.act {
		display: grid;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
</style>
