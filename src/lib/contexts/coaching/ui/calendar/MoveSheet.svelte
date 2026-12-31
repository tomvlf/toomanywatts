<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { MoveDayView } from '$lib/contexts/coaching/application/queries/move-days';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { dayName } from './format';
	import { messages } from '../messages';

	/**
	 * The Move sheet: the days a workout can move to, each a button with the day, what the
	 * day holds, the coach rule the move would go past, and "Best" on the nearest free day.
	 */
	let {
		open = $bindable(false),
		title,
		days,
		today,
		saving,
		onpick
	}: {
		/** Whether the sheet is open. */
		open?: boolean;
		/** "Move long ride". */
		title: string;
		/** Null while the days are still read. */
		days: readonly MoveDayView[] | null;
		/** Today. */
		today: string;
		/** A save is in flight; the pressed button stays disabled until it ends. */
		saving: boolean;
		/** Called with the chosen day. */
		onpick: (day: string) => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
</script>

<Sheet {title} bind:open>
	{#if days == null}
		<p class="loading" role="status">{m.loading}</p>
	{:else}
		<ul class="rows">
			{#each days as day (day.date)}
				<li>
					<button type="button" disabled={saving} onclick={() => onpick(day.date)}>
						<b>{dayName(day.date, today)}</b>
						<span>
							{day.hold}
							{#if day.warning}<small>{day.warning}</small>{/if}
						</span>
						{#if day.best}<em>{m.best}</em>{/if}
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
		grid-template-columns: 5.5rem minmax(0, 1fr) auto;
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
	}
	.rows span small {
		display: block;
		color: var(--color-warn-text);
	}
	.rows em {
		padding: 0.2rem 0.7rem;
		border-radius: 99px;
		background: var(--color-text);
		color: var(--color-surface);
		font-size: 0.9375rem;
		font-style: normal;
		font-weight: 650;
	}
</style>
