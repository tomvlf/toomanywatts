<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { EFFORT_NAMES } from '$lib/shared-kernel/effort';
	import type { SetupDay } from '../application/dto';
	import { hours, shortHours } from '$lib/shared-kernel/format';
	import { WEEK } from './weekdays';

	/**
	 * The week as seven day buttons. A chosen day shows what it becomes in the season's biggest
	 * week: long, hard or easy, and its minutes. The bar repeats the minutes; the text is the value.
	 */
	let {
		chosen,
		planned,
		toggle
	}: {
		/** Chosen weekdays, 0 = Sunday. */
		chosen: readonly number[];
		/** What the season puts on each day. */
		planned: readonly SetupDay[];
		/** Called when a day is pressed. */
		toggle: (weekday: number) => void;
	} = $props();

	/** The words for each kind of session. */
	const KIND = { ...EFFORT_NAMES, long: 'Long' } as const;
	/** The minutes of the longest day. */
	const top = $derived(Math.max(1, ...planned.map((day) => day.minutes)));
</script>

<div class="week" role="group" aria-label="Training days">
	{#each WEEK as { label, weekday } (weekday)}
		{@const on = chosen.includes(weekday)}
		{@const day = on ? planned.find((item) => item.weekday === weekday) : undefined}
		<button
			type="button"
			aria-pressed={on}
			aria-label={day ? `${label}, ${KIND[day.kind].toLowerCase()}, ${hours(day.minutes)}` : label}
			data-kind={day?.kind}
			onclick={() => toggle(weekday)}
		>
			<b>{label.slice(0, 3)}</b>
			<span class="bar" aria-hidden="true">
				<i style:height={day ? `${(day.minutes / top) * 100}%` : '0'}></i>
			</span>
			{#if on}
				<!-- Nothing until there is a season; then a day without a session says so. -->
				<span>{day ? KIND[day.kind] : planned.length ? '--' : '\u00a0'}</span>
				<small aria-hidden="true">{day ? shortHours(day.minutes) : '\u00a0'}</small>
			{:else}
				<span class="off" aria-hidden="true">Off</span>
				<small>&nbsp;</small>
			{/if}
		</button>
	{/each}
</div>

<style>
	.week {
		container-type: inline-size;
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.25rem;
	}
	button {
		display: grid;
		grid-template-rows: auto 3.25rem auto auto;
		justify-items: center;
		gap: 0.15rem;
		min-width: 0;
		padding: 0.5rem 0 0.45rem;
		border: 1.5px solid var(--color-control-border);
		border-radius: 0.8rem;
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-size: 0.8125rem;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	button[aria-pressed='true'] {
		border-color: var(--color-text);
		box-shadow: inset 0 0 0 1px var(--color-text);
	}
	button[aria-pressed='false'] {
		border-style: dashed;
	}
	button:hover {
		background: var(--color-surface-sunken);
	}
	button:focus-visible {
		outline-width: 3px;
		outline-offset: 1px;
		z-index: 1;
	}
	b {
		font-size: 0.875rem;
	}
	small {
		font-size: inherit;
	}
	@container (max-width: 17rem) {
		button {
			font-size: 0.75rem;
		}
		b {
			font-size: 0.8125rem;
		}
	}
	.off {
		color: var(--color-muted);
	}
	[aria-pressed='false'] b {
		color: var(--color-muted);
		font-weight: 500;
	}
	.bar {
		display: flex;
		align-items: end;
		align-self: stretch;
		width: 1.1rem;
	}
	i {
		width: 100%;
		border-radius: 0.3rem;
		background: var(--color-text);
		transition: height 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	[data-kind='easy'] i {
		background: color-mix(in srgb, var(--color-text) 45%, var(--color-surface));
	}
</style>
