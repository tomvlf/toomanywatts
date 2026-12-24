<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import { kindLabel, type RoadDay } from '../../application/queries/coach-road';
	import { hours } from '../../application/queries/duration';
	import { sportLabel } from '../../application/dto';

	/** A past day whose session has no recording: import it, or say it was missed. */
	let {
		day = $bindable(null),
		onimport,
		onmissed
	}: {
		/** Null closes the sheet. */
		day: RoadDay | null;
		onimport: () => void;
		/** Left out for a plan that never marks a session missed. */
		onmissed?: () => void;
	} = $props();

	// The sheet slides out with its words still on it.
	let shown = $state.raw<RoadDay | null>(null);
	$effect.pre(() => {
		if (day) shown = day;
	});
	const session = $derived(shown?.session ?? null);
	const weekday = $derived(
		shown
			? new Date(`${shown.date}T00:00:00Z`).toLocaleDateString('en-GB', {
					weekday: 'long',
					timeZone: 'UTC'
				})
			: ''
	);
</script>

<Sheet title={weekday} bind:open={() => day !== null, (open) => !open && (day = null)}>
	{#if session}
		<p class="workout">
			<b>{session.title ?? kindLabel(session.kind, session.sport, sportLabel)}</b>
			{hours(session.minutes)}
		</p>
		<p>Nothing recorded</p>
		<div class="act">
			<button type="button" class="main" onclick={onimport}>
				Import the {sportLabel(session.sport).toLowerCase()}
			</button>
			{#if onmissed}<button type="button" onclick={onmissed}>I missed it</button>{/if}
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
	button {
		min-height: 54px;
		padding: 0 1.25rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.0625rem;
		font-weight: 700;
	}
	.main {
		background: var(--action);
		color: var(--color-on-action);
	}
	button:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
