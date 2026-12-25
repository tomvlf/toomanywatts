<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { tick } from 'svelte';
	import type { CalendarWeekView } from '$lib/contexts/coaching/application/queries/calendar-month';
	import { shortHours } from '$lib/contexts/coaching/application/queries/duration';
	import { addMonths, monthOf, moveDay } from '../month-grid';

	/**
	 * The month as Monday-to-Sunday weeks of day buttons. One tab stop: arrows, Home, End,
	 * PageUp and PageDown move the focus, Enter or a click chooses. A key that leaves the
	 * month asks for the next one; the route loads it and the focus follows.
	 */
	let {
		weeks,
		month,
		chosen,
		label,
		onpick,
		onmonth
	}: {
		weeks: readonly CalendarWeekView[];
		month: string;
		chosen: string;
		/** The month's name, for the group's label. */
		label: string;
		onpick: (day: string) => void;
		onmonth: (month: string) => void;
	} = $props();

	const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
	let grid = $state<HTMLDivElement>();

	// The keyboard's day; it follows the chosen day and the shown month from outside.
	// svelte-ignore state_referenced_locally (the first value only; the effects below keep it in sync)
	let focused = $state(chosen);
	// svelte-ignore state_referenced_locally
	let lastChosen = chosen;
	// svelte-ignore state_referenced_locally
	let lastMonth = month;
	/** A key moved the focus into another month; focus that day once it draws. */
	let pendingFocus = $state<string | null>(null);
	$effect(() => {
		if (chosen !== lastChosen) {
			lastChosen = chosen;
			focused = chosen;
			pendingFocus = null;
		}
	});
	$effect(() => {
		if (month !== lastMonth) {
			const delta =
				(Number(month.slice(0, 4)) - Number(lastMonth.slice(0, 4))) * 12 +
				Number(month.slice(5)) -
				Number(lastMonth.slice(5));
			lastMonth = month;
			if (monthOf(focused) !== month)
				focused = monthOf(chosen) === month ? chosen : addMonths(focused, delta);
		}
	});

	// A redraw destroys the focused button, so a key that left the month puts the focus
	// back itself once the new month's days exist.
	$effect(() => {
		void weeks;
		const pending = pendingFocus;
		if (!pending || !grid) return;
		const button = grid.querySelector<HTMLButtonElement>(`button[data-day="${pending}"]`);
		if (button) {
			pendingFocus = null;
			button.focus();
		}
	});

	/** Bar height: 2 h 50 fills the cell; unknown minutes take the lowest bar. */
	const height = (minutes: number | null) => (minutes == null ? 0 : Math.min(100, minutes / 1.7));

	async function key(event: KeyboardEvent, day: string) {
		const next = moveDay(day, event.key);
		if (!next) return;
		event.preventDefault();
		focused = next;
		if (monthOf(next) !== month) {
			pendingFocus = next;
			onmonth(monthOf(next));
			return;
		}
		await tick();
		grid?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
	}
</script>

<div class="grid" bind:this={grid} role="group" aria-label={label}>
	{#each WEEKDAYS as weekday, index (index)}
		<span class="wd" aria-hidden="true">{weekday}</span>
	{/each}
	<span class="tot" aria-hidden="true"></span>
	{#each weeks as week (week.start)}
		{#each week.days as day (day.date)}
			<button
				type="button"
				class="day"
				class:off={!day.inMonth}
				class:today={day.today}
				class:sel={day.date === chosen}
				data-day={day.date}
				tabindex={day.date === focused ? 0 : -1}
				aria-pressed={day.date === chosen}
				aria-label={day.spoken}
				onkeydown={(event) => key(event, day.date)}
				onclick={() => {
					pendingFocus = null;
					onpick(day.date);
				}}
			>
				<span class="slot">
					{#if day.goal}
						<svg
							class="flag"
							width="26"
							height="26"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.6"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d="M6 21V4M6 4.500h12l-3 4 3 4H6" />
						</svg>
					{/if}
					{#each day.items as item (item.key)}
						{#if item.drawn}
							<i
								class="bar {item.state} k-{item.effort}"
								style="--h:{height(item.minutes)}"
							>
								<em>{shortHours(item.minutes)}</em>
							</i>
						{/if}
					{/each}
				</span>
				<span class="n">{Number(day.date.slice(8))}</span>
			</button>
		{/each}
		<span class="tot"><b>{week.sum}</b></span>
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		grid-template-rows: 1.4rem;
		grid-auto-rows: minmax(46px, 1fr);
		min-height: 0;
	}
	.wd {
		color: var(--color-calendar-muted);
		font-size: 0.875rem;
		font-weight: 600;
		text-align: center;
	}
	.tot {
		display: none;
	}
	.day {
		display: grid;
		grid-template-rows: minmax(0, 1fr) 1.4rem;
		justify-items: center;
		gap: 3px;
		padding: 3px 4px;
		border: 0;
		border-radius: 12px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.4rem;
		cursor: pointer;
	}
	.day.off {
		color: var(--color-calendar-muted);
	}
	.day .n {
		padding: 0 0.4rem;
		border-radius: 99px;
	}
	.day.today .n {
		background: var(--color-calendar-ink);
		color: var(--color-calendar-surface);
	}
	.day.sel {
		background: var(--color-calendar-selected);
	}
	.day .slot {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		width: 100%;
		height: 100%;
	}
	.day .slot .flag {
		margin: auto;
		color: var(--color-calendar-hard);
	}
	.day .bar {
		flex: 1;
		height: calc(var(--h) * 1%);
		min-height: 7px;
		border-radius: 6px 6px 2px 2px;
		background: color-mix(in srgb, var(--kind) 34%, var(--color-calendar-surface));
	}
	.day .bar.done {
		background: var(--kind);
	}
	.day .bar.planned {
		border: 1.5px solid var(--kind);
	}
	.day .bar.held,
	.day .bar.open,
	.day .bar.missed,
	.day .bar.skipped {
		height: 9px;
		background: none;
		border: 1.5px dashed var(--color-calendar-line);
	}
	.day .bar.elsewhere {
		background: none;
		border: 1.5px solid var(--color-calendar-line);
	}
	.day .bar em {
		display: none;
		font-style: normal;
	}
	.k-easy {
		--kind: var(--color-calendar-easy);
	}
	.k-long {
		--kind: var(--color-calendar-long);
	}
	.k-hard {
		--kind: var(--color-calendar-hard);
	}
	.k-other {
		--kind: var(--color-calendar-other);
	}
	/* Days of other months: muted number, bars mixed back towards the surface. */
	.day.off .bar.done {
		background: color-mix(in srgb, var(--kind) 45%, var(--color-calendar-surface));
	}
	.day.off .bar.planned {
		background: color-mix(in srgb, var(--kind) 14%, var(--color-calendar-surface));
		border-color: color-mix(in srgb, var(--kind) 55%, var(--color-calendar-surface));
	}
	@container calendar-page (min-width: 900px) {
		.grid {
			grid-template-columns: repeat(7, minmax(0, 1fr)) 5.5rem;
			grid-template-rows: 1.75rem;
			grid-auto-rows: minmax(0, 1fr);
		}
		.tot {
			display: grid;
			place-content: center end;
			justify-items: end;
			color: var(--color-calendar-muted);
			font-weight: 600;
		}
		.tot b {
			color: var(--color-calendar-ink);
			font-size: 1.125rem;
		}
		.day {
			min-height: 84px;
			grid-template-rows: minmax(0, 1fr) 1.6rem;
			padding: 6px;
			font-size: 1.0625rem;
			border-radius: 16px;
		}
		.day .slot {
			position: relative;
		}
		.day .bar {
			min-height: 24px;
			border-radius: 8px;
		}
		.day .bar em {
			display: block;
			padding: 1px 7px;
			overflow: hidden;
			font-size: 0.875rem;
			line-height: 1.4rem;
			white-space: nowrap;
			color: var(--color-calendar-ink);
		}
		.day .bar.planned em {
			padding: 0 5.5px;
		}
		.day .bar.done em {
			color: var(--color-calendar-on-bar);
		}
		.day .bar.done.k-long em {
			color: var(--color-calendar-on-long);
		}
		.day .bar.held em,
		.day .bar.open em,
		.day .bar.missed em,
		.day .bar.skipped em,
		.day .bar.elsewhere em {
			padding: 0 5.5px;
			color: var(--color-calendar-muted);
		}
		.day .bar.held,
		.day .bar.open,
		.day .bar.missed,
		.day .bar.skipped {
			height: 24px;
		}
		/* Other months' bars keep their labels readable: ink on the pale mixes. */
		.day.off .bar.k-easy em,
		.day.off .bar.k-long em,
		.day.off .bar.k-hard em,
		.day.off .bar.k-other em {
			color: var(--color-calendar-ink);
		}
	}
</style>
