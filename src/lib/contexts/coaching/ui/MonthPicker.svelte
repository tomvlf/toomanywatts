<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import { tick, untrack } from 'svelte';
	import { addMonths, monthGrid, monthOf, moveDay } from './month-grid';
	import { weekDays } from './weekdays';
	import { messages } from './messages';

	/**
	 * One month of days to pick from. Arrow keys move by day and week, Page Up and Page Down by
	 * month; only one day is in the tab order. Days before `min` cannot be picked.
	 */
	let {
		value,
		min,
		start,
		label,
		pick
	}: {
		/** The picked day; null for none yet. */
		value: string | null;
		/** The first day that can be picked. */
		min: string;
		/** The day the calendar opens on when nothing is picked. */
		start: string;
		/** What the calendar is for, for people who hear the page. */
		label: string;
		/** Called with the picked day. */
		pick: (day: string) => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The days of the week, from Monday, with their names on screen. */
	const WEEKDAYS = weekDays();

	/** The later one of two days. */
	const latest = (a: string, b: string) => (a > b ? a : b);
	/** The day the keyboard is on; its month is the one shown. */
	let focused = $state(untrack(() => latest(value ?? start, min)));
	// A date typed elsewhere moves the calendar along.
	$effect(() => {
		if (value) focused = value;
	});
	/** The shown month. */
	const month = $derived(monthOf(focused));
	/** The weeks of that month. */
	const weeks = $derived(monthGrid(month));
	/** The table on the page. */
	let grid = $state<HTMLTableElement>();

	/** Shows another month. */
	const turn = (months: number) => (focused = latest(addMonths(focused, months), min));
	/** Moves the focus with the keyboard. */
	async function onkeydown(event: KeyboardEvent) {
		const next = moveDay(focused, event.key);
		if (!next) return;
		event.preventDefault();
		focused = latest(next, min);
		await tick();
		grid?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
	}
</script>

<div class="month">
	<div class="top">
		<button
			type="button"
			class="turn"
			aria-label={m.previous_month}
			disabled={month <= monthOf(min)}
			onclick={() => turn(-1)}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
		</button>
		<strong aria-live="polite">{formatDate(focused, 'monthYear')}</strong>
		<button type="button" class="turn" aria-label={m.next_month} onclick={() => turn(1)}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
		</button>
	</div>
	<table aria-label={label} bind:this={grid}>
		<thead>
			<tr>
				{#each WEEKDAYS as day (day.weekday)}<th scope="col" abbr={day.label}>
						{day.short.slice(0, 2)}
					</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each weeks as week, index (index)}
				<tr>
					{#each week as day, column (column)}
						<td>
							{#if day}
								<button
									type="button"
									class="day"
									tabindex={day === focused ? 0 : -1}
									aria-pressed={day === value}
									aria-label={formatDate(day, 'weekdayDateLong')}
									disabled={day < min}
									{onkeydown}
									onclick={() => {
										focused = day;
										pick(day);
									}}
								>
									{Number(day.slice(8))}
								</button>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	/* Six rows always, so nothing jumps while you leaf through months. */
	.month {
		min-height: 21.5rem;
	}
	.top {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		text-align: center;
	}
	strong {
		font-size: 1.0625rem;
	}
	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
	}
	.turn {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border-radius: 50%;
	}
	.turn:hover:not(:disabled) {
		background: var(--color-surface-sunken);
	}
	.turn svg {
		width: 1.4rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th {
		padding: 0.35rem 0;
		color: var(--color-muted);
		font-size: 0.875rem;
		font-weight: 500;
	}
	td {
		padding: 0;
		text-align: center;
	}
	.day {
		width: 100%;
		max-width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border-radius: 50%;
		font-weight: 600;
	}
	.day:hover:not(:disabled, [aria-pressed='true']) {
		background: var(--color-surface-sunken);
	}
	button:disabled {
		color: var(--color-muted);
		font-weight: 400;
		opacity: 0.55;
		cursor: default;
	}
	.day[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	button:focus-visible {
		outline-width: 3px;
		outline-offset: 1px;
	}
</style>
