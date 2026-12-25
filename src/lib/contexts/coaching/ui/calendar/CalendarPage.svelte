<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/figtree';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type {
		CalendarItem,
		CalendarWeekView
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import { weekLineName } from '$lib/contexts/coaching/application/queries/calendar-month';
	import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
	import { daysUntil } from '$lib/contexts/coaching/application/queries/coach-summary';
	import type { MoveDayView } from '$lib/contexts/coaching/application/queries/move-days';
	import type { QuickWorkout } from '$lib/contexts/coaching/application/queries/quick-workouts';
	import type { WorkoutProfileDto } from '$lib/contexts/workouts/application/queries/workout-profile';
	import { addMonths } from '../month-grid';
	import AddSheet from './AddSheet.svelte';
	import DayCard from './DayCard.svelte';
	import type { DragHandlers } from './drag.svelte';
	import { monthName } from './format';
	import MonthBars from './MonthBars.svelte';
	import MoveSheet from './MoveSheet.svelte';

	/**
	 * The calendar page: the shown month as bars, the chosen day's card beside or under it.
	 * The root is the full-bleed cell and the query container; everything inside takes the
	 * page's colors, so sheets opened here look like this page.
	 */
	let {
		month,
		today,
		weeks,
		chosen,
		goal,
		planId,
		planOver,
		start,
		coachOffers,
		note,
		notice,
		loadError,
		empty,
		connected,
		intervalsLine,
		workout,
		saving,
		insidePlan,
		message,
		changeError,
		focusRequest,
		glide,
		drag,
		moveOpen = $bindable(false),
		moveTitle,
		moveDays,
		addOpen = $bindable(false),
		addDay,
		addRows,
		onpick,
		onmonth,
		ontoday,
		ongoal,
		onretry,
		onstart,
		onmove,
		onskip,
		onrestore,
		onremove,
		onunlink,
		onadd,
		onmoveto,
		onaddpick,
		onundo,
		onexpire
	}: {
		/** The shown month, "YYYY-MM"; null until the first read says what today is. */
		month: string | null;
		/** The plan's own day; null until the first read. */
		today: string | null;
		weeks: readonly CalendarWeekView[];
		/** The chosen day; null until the first read. */
		chosen: string | null;
		goal: { name: string; date: string } | null;
		planId: string | null;
		/** Today is past the goal day: the page behaves as without a plan. */
		planOver: boolean;
		start: { planId: string; sessionId: string } | null;
		coachOffers: boolean;
		note: CoachNote | null;
		/** A plain alert: the coach's decision or the recorder could not be read. */
		notice: string | null;
		/** The month could not be read; the last good month stays. */
		loadError: string | null;
		/** No plan and nothing recorded at all: the empty state replaces the page. */
		empty: boolean;
		connected: boolean;
		/** The Intervals.icu line, rendered under the grid or on the card; see 6.4. */
		intervalsLine: Snippet;
		workout: (id: string) => Promise<{ title: string | null; profile: WorkoutProfileDto | null }>;
		/** A save is in flight; every change button stays disabled until it ends. */
		saving: boolean;
		/** The chosen day falls inside the plan's own first and last day. */
		insidePlan: boolean;
		/** The message of the last change, with its Undo; null when there is none. */
		message: { text: string; undo: boolean } | null;
		/** A change that failed; stays until the next action. */
		changeError: string | null;
		/** A day to focus once it draws. */
		focusRequest: { day: string; n: number } | null;
		/** The keys of the bars that changed, named for one view transition only. */
		glide: readonly string[];
		/** Dragging planned bars; null when the page cannot change the plan. */
		drag: DragHandlers | null;
		moveOpen?: boolean;
		moveTitle: string;
		/** Null while the days are still read. */
		moveDays: readonly MoveDayView[] | null;
		addOpen?: boolean;
		/** The free day the Add sheet adds to. */
		addDay: string;
		/** Null while the rows are still read. */
		addRows: readonly QuickWorkout[] | null;
		onpick: (day: string) => void;
		onmonth: (month: string) => void;
		ontoday: () => void;
		ongoal: () => void;
		onretry: () => void;
		onstart: () => void;
		onmove: (item: CalendarItem) => void;
		onskip: (item: CalendarItem) => void;
		onrestore: (item: CalendarItem) => void;
		onremove: (item: CalendarItem) => void;
		onunlink: (item: CalendarItem) => void;
		onadd: () => void;
		onmoveto: (day: string) => void;
		onaddpick: (row: QuickWorkout) => void;
		onundo: () => void;
		/** The message's six seconds elapsed. */
		onexpire: () => void;
	} = $props();

	const ready = $derived(month != null && today != null && chosen != null);
	const title = $derived(month != null && today != null ? monthName(month, today) : 'Calendar');
	const chosenDay = $derived(
		weeks.flatMap((week) => week.days).find((day) => day.date === chosen) ?? null
	);
	/** A day of the shown month holds an Intervals.icu workout: on a phone the line
	 *  stands on that day's card instead of under the grid. */
	const monthHasElsewhere = $derived(
		weeks.some((week) =>
			week.days.some(
				(day) => day.inMonth && day.items.some((item) => item.state === 'elsewhere')
			)
		)
	);
	/** The week line names the chosen day's week, else the shown month's first. */
	const lineWeek = $derived(
		weeks.find((week) => week.days.some((day) => day.date === chosen)) ?? weeks[0] ?? null
	);
	const daysLeft = $derived(goal != null && today != null ? daysUntil(goal.date, today) : null);
	/** The flag button: with a plan, until the goal day has passed. */
	const flag = $derived(
		planId != null && goal != null && today != null && today <= goal.date && daysLeft != null
	);
	const shift = (by: number) => addMonths(`${month}-01`, by).slice(0, 7);

	// The message stays six seconds, and longer while the pointer or the focus is on it.
	let timer: ReturnType<typeof setTimeout> | undefined;
	const stopTimer = () => clearTimeout(timer);
	const startTimer = () => {
		stopTimer();
		timer = setTimeout(() => onexpire(), 6000);
	};
	$effect(() => {
		if (!message) return;
		startTimer();
		return stopTimer;
	});
</script>

<div class="cal">
	{#if !ready}
		<h1 class="visually-hidden">Calendar</h1>
		{#if !loadError}<p class="visually-hidden" role="status">Loading…</p>{/if}
	{:else if empty}
		<section class="empty">
			<h1>Nothing here yet</h1>
			<a class="go" href={resolve('/coach')}>Make a plan</a>
			<a class="go quiet" href={resolve('/settings#import')}>Import rides</a>
			{#if !connected}
				<a class="go quiet" href={resolve('/settings#intervals')}>Connect Intervals.icu</a>
			{/if}
		</section>
	{:else}
		<div class="page">
			<section class="month">
				<header>
					<h1 aria-live="polite">{title}</h1>
					<nav class="steps" aria-label="Month">
						<button
							type="button"
							class="round"
							aria-label="Previous month"
							onclick={() => onmonth(shift(-1))}
						>
							<svg
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M14.500 5.500 8 12l6.500 6.500" />
							</svg>
						</button>
						<button type="button" class="now" onclick={ontoday}>Today</button>
						<button
							type="button"
							class="round"
							aria-label="Next month"
							onclick={() => onmonth(shift(1))}
						>
							<svg
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M9.500 5.500 16 12l-6.500 6.500" />
							</svg>
						</button>
					</nav>
				</header>
				<p class="sum">
					{#if lineWeek && today}
						<span>{weekLineName(lineWeek.start, today)}: <b>{lineWeek.text}</b></span>
					{/if}
					{#if flag && goal && daysLeft != null}
						<button type="button" class="flag" onclick={ongoal}>
							<svg
								width="20"
								height="20"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.4"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M6 21V4M6 4.500h12l-3 4 3 4H6" />
							</svg>
							{daysLeft === 0 ? 'Today' : `${daysLeft} days`}
						</button>
					{/if}
				</p>
				<MonthBars
					{weeks}
					month={month!}
					chosen={chosen!}
					label={title}
					{focusRequest}
					{glide}
					{drag}
					{onpick}
					{onmonth}
				/>
				{#if connected}
					<div class="intervals-grid" class:has-elsewhere={monthHasElsewhere}>
						{@render intervalsLine()}
					</div>
				{/if}
			</section>
			{#if chosenDay && today}
				<DayCard
					day={chosenDay}
					{today}
					planned={planId != null && !planOver}
					{daysLeft}
					{start}
					{coachOffers}
					{note}
					{workout}
					{saving}
					{insidePlan}
					intervalsLine={connected ? intervalsLine : undefined}
					{onstart}
					{onmove}
					{onskip}
					{onrestore}
					{onremove}
					{onunlink}
					{onadd}
				/>
			{/if}
		</div>
	{/if}
	{#if loadError}
		<p class="alert" role="alert">
			{loadError}
			<button type="button" onclick={onretry}>Try again</button>
		</p>
	{/if}
	{#if notice}
		<p class="alert" role="alert">{notice}</p>
	{/if}
	{#if changeError}
		<p class="alert" role="alert">{changeError}</p>
	{/if}
	{#if message}
		<div
			class="toast"
			role="status"
			onpointerenter={stopTimer}
			onpointerleave={startTimer}
			onfocusin={stopTimer}
			onfocusout={startTimer}
		>
			<span>{message.text}</span>
			{#if message.undo}
				<button type="button" onclick={onundo}>Undo</button>
			{/if}
		</div>
	{/if}
	{#if today}
		<MoveSheet
			bind:open={moveOpen}
			title={moveTitle}
			days={moveDays}
			{today}
			{saving}
			onpick={onmoveto}
		/>
		<AddSheet bind:open={addOpen} day={addDay} {today} rows={addRows} {saving} onpick={onaddpick} />
	{/if}
</div>

<style>
	.cal {
		/* The app's own parts inside this page (sheets, dialogs) take its palette too. */
		--color-surface: var(--color-calendar-surface);
		--color-surface-sunken: var(--color-calendar-selected);
		--color-surface-raised: var(--color-calendar-surface);
		--color-text: var(--color-calendar-ink);
		--color-text-strong: var(--color-calendar-ink);
		--color-muted: var(--color-calendar-muted);
		--color-border: var(--color-calendar-line);
		--color-border-soft: var(--color-calendar-line);
		--color-focus: var(--color-calendar-focus);
		--action: var(--color-calendar-ink);
		--color-on-action: var(--color-calendar-surface);
		/* The full-bleed cell: main.bleed > * gives flex: none and a side margin. */
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		display: flex;
		flex-direction: column;
		container: calendar-page / inline-size;
		background: var(--color-calendar-surface);
		color: var(--color-calendar-ink);
		font:
			16px/1.5 'Figtree Variable',
			system-ui,
			sans-serif;
	}
	.page {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.month {
		flex: 1 1 auto;
		display: grid;
		grid-template-rows: auto auto 1fr;
		padding: 0.75rem 0.75rem 0;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding-left: 0.5rem;
	}
	h1 {
		margin: 0;
		font-size: 1.75rem;
		font-weight: 750;
		line-height: 1.08;
		letter-spacing: -0.02em;
	}
	.steps {
		display: flex;
		gap: 0.4rem;
	}
	.steps button {
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-calendar-selected);
		color: var(--color-calendar-ink);
	}
	.now {
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-calendar-selected);
		color: var(--color-calendar-ink);
		font-weight: 650;
	}
	.sum {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		margin: 0;
		max-width: none;
		padding: 0 0.5rem;
		font-weight: 600;
	}
	.sum b {
		font-variant-numeric: tabular-nums;
	}
	.intervals-grid {
		padding: 0.25rem 0.5rem 0.75rem;
	}
	/* On a phone the line stands on the card of a day that has an Intervals.icu
	   workout; under the grid only when no day of this month has one. Desktop
	   always keeps it under the grid. */
	@container calendar-page (max-width: 899px) {
		.intervals-grid.has-elsewhere {
			display: none;
		}
	}
	.flag {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}
	.empty {
		display: grid;
		gap: 0.75rem;
		align-content: center;
		width: min(100%, 24rem);
		min-height: 70dvh;
		margin-inline: auto;
		padding: 1.25rem;
	}
	.empty h1 {
		margin-bottom: 1rem;
		font-size: 2.25rem;
		text-align: center;
	}
	.go {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 52px;
		padding: 0 1.5rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-calendar-ink);
		color: var(--color-calendar-surface);
		font-weight: 700;
		white-space: nowrap;
		text-decoration: none;
	}
	.go.quiet {
		background: var(--color-calendar-selected);
		color: var(--color-calendar-ink);
	}
	.alert {
		margin: 0.75rem 1rem 0;
		max-width: none;
	}
	.alert button {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		cursor: pointer;
	}
	.toast {
		position: fixed;
		z-index: 40;
		left: 50%;
		/* Above the phone's bottom tab bar; the rail leaves the bottom free from 700 px. */
		bottom: calc(3.5rem + env(safe-area-inset-bottom) + 0.75rem);
		translate: -50% 0;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		max-width: calc(100vw - 1.5rem);
		padding: 0 0.5rem 0 1.25rem;
		border-radius: 99px;
		background: var(--color-calendar-card);
		color: var(--color-calendar-card-ink);
		font-weight: 600;
		white-space: nowrap;
		box-shadow: 0 8px 24px color-mix(in srgb, var(--color-calendar-ink) 30%, transparent);
	}
	@media (min-width: 700px) {
		.toast {
			bottom: 1rem;
		}
	}
	.toast span {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.toast button {
		min-height: 44px;
		padding: 0 0.9rem;
		border: 0;
		background: none;
		color: var(--color-calendar-card-focus);
		font: inherit;
		font-weight: 750;
		cursor: pointer;
	}
	@container calendar-page (min-width: 900px) {
		.page {
			flex-direction: row;
		}
		.month {
			padding: 1.5rem 1.5rem 1.5rem 2rem;
		}
		h1 {
			font-size: 2.75rem;
		}
	}
</style>
