<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type {
		CalendarItem,
		CalendarWeekView
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
	import { daysUntil } from '$lib/contexts/coaching/application/queries/coach-summary';
	import type { MoveDayView } from '$lib/contexts/coaching/application/queries/move-days';
	import type { QuickWorkout } from '$lib/contexts/coaching/application/queries/quick-workouts';
	import type { EffortBlock } from '$lib/shared-kernel/effort';
	import { addMonths } from '../month-grid';
	import AddSheet from './AddSheet.svelte';
	import DayCard from './DayCard.svelte';
	import type { DragHandlers } from './drag.svelte';
	import { monthName, weekLineName } from './format';
	import MonthBars from './MonthBars.svelte';
	import MoveSheet from './MoveSheet.svelte';
	import { messages } from '../messages';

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
		/** The weeks of the shown month. */
		weeks: readonly CalendarWeekView[];
		/** The chosen day; null until the first read. */
		chosen: string | null;
		/** The goal of the plan; null without one. */
		goal: { name: string; date: string } | null;
		/** The unique name of the plan; null without one. */
		planId: string | null;
		/** Today is past the goal day: the page behaves as without a plan. */
		planOver: boolean;
		/** The session that can start now; null without one. */
		start: { planId: string; sessionId: string } | null;
		/** Whether the coach offers a session today. */
		coachOffers: boolean;
		/** What the coach says about today. */
		note: CoachNote | null;
		/** A plain alert: the coach's decision or the recorder could not be read. */
		notice: string | null;
		/** The month could not be read; the last good month stays. */
		loadError: string | null;
		/** No plan and nothing recorded at all: the empty state replaces the page. */
		empty: boolean;
		/** Whether Intervals.icu is connected. */
		connected: boolean;
		/** The Intervals.icu line, rendered under the grid or on the card; see 6.4. */
		intervalsLine: Snippet;
		/** Reads the name and the shape of a workout. */
		workout: (
			id: string
		) => Promise<{ title: string | null; blocks: readonly EffortBlock[] | null }>;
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
		/** Whether the Move sheet is open. */
		moveOpen?: boolean;
		/** The title of the Move sheet. */
		moveTitle: string;
		/** Null while the days are still read. */
		moveDays: readonly MoveDayView[] | null;
		/** Whether the Add sheet is open. */
		addOpen?: boolean;
		/** The free day the Add sheet adds to. */
		addDay: string;
		/** Null while the rows are still read. */
		addRows: readonly QuickWorkout[] | null;
		/** Called when a day is chosen. */
		onpick: (day: string) => void;
		/** Called when another month is asked for. */
		onmonth: (month: string) => void;
		/** Called to go back to today. */
		ontoday: () => void;
		/** Called to go to the day of the goal. */
		ongoal: () => void;
		/** Called to read the month again. */
		onretry: () => void;
		/** Called to start today's session. */
		onstart: () => void;
		/** Called to move a workout. */
		onmove: (item: CalendarItem) => void;
		/** Called to skip a workout. */
		onskip: (item: CalendarItem) => void;
		/** Called to put a skipped workout back. */
		onrestore: (item: CalendarItem) => void;
		/** Called to take away a workout the athlete added. */
		onremove: (item: CalendarItem) => void;
		/** Called to separate a ride from its planned session. */
		onunlink: (item: CalendarItem) => void;
		/** Called to add a workout. */
		onadd: () => void;
		/** Called with the day a workout moves to. */
		onmoveto: (day: string) => void;
		/** Called with the workout to add. */
		onaddpick: (row: QuickWorkout) => void;
		/** Called to undo the last change. */
		onundo: () => void;
		/** The message's six seconds elapsed. */
		onexpire: () => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** True once there is something to show. */
	const ready = $derived(month != null && today != null && chosen != null);
	/** The name of the month. */
	const title = $derived(month != null && today != null ? monthName(month, today) : m.calendar);
	/** The chosen day with everything in it. */
	const chosenDay = $derived(
		weeks.flatMap((week) => week.days).find((day) => day.date === chosen) ?? null
	);
	/** A day of the shown month holds an Intervals.icu workout: on a phone the line
	 *  stands on that day's card instead of under the grid. */
	const monthHasElsewhere = $derived(
		weeks.some((week) =>
			week.days.some((day) => day.inMonth && day.items.some((item) => item.state === 'elsewhere'))
		)
	);
	/** The week line names the chosen day's week, else the shown month's first. */
	const lineWeek = $derived(
		weeks.find((week) => week.days.some((day) => day.date === chosen)) ?? weeks[0] ?? null
	);
	/** Days left until the goal; null without a goal. */
	const daysLeft = $derived(goal != null && today != null ? daysUntil(goal.date, today) : null);
	/** The flag button: with a plan, until the goal day has passed. */
	const flag = $derived(
		planId != null && goal != null && today != null && today <= goal.date && daysLeft != null
	);
	/** The month a number of months away from the shown one. */
	const shift = (by: number) => addMonths(`${month}-01`, by).slice(0, 7);

	// The message stays six seconds, and longer while the pointer or the focus is on it.
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** Keeps the message on screen. */
	const stopTimer = () => clearTimeout(timer);
	/** Lets the message go after six seconds. */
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
		<h1 class="visually-hidden">{m.calendar}</h1>
		{#if !loadError}<p class="visually-hidden" role="status">{m.loading}</p>{/if}
	{:else if empty}
		<section class="empty">
			<h1>{m.nothing_here}</h1>
			<a class="go" href={resolve('/coach')}>{m.make_plan}</a>
			<a class="go quiet" href={resolve('/settings#import')}>{m.import_rides}</a>
			{#if !connected}
				<a class="go quiet" href={resolve('/settings#intervals')}>{m.connect_intervals}</a>
			{/if}
		</section>
	{:else}
		<div class="page">
			<section class="month">
				<header>
					<h1 aria-live="polite">{title}</h1>
					<nav class="steps" aria-label={m.month}>
						<button
							type="button"
							class="round"
							aria-label={m.previous_month}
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
						<button type="button" class="now" onclick={ontoday}>{m.today}</button>
						<button
							type="button"
							class="round"
							aria-label={m.next_month}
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
							{daysLeft === 0 ? m.today : m.days_count(daysLeft)}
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
					<div class={['intervals-grid', { 'has-elsewhere': monthHasElsewhere }]}>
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
			{phrase(loadError)}
			<button type="button" onclick={onretry}>{m.try_again}</button>
		</p>
	{/if}
	{#if notice}
		<p class="alert" role="alert">{phrase(notice)}</p>
	{/if}
	{#if changeError}
		<p class="alert" role="alert">{phrase(changeError)}</p>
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
				<button type="button" onclick={onundo}>{m.undo}</button>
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
		/* The full-bleed cell: main.bleed > * gives flex: none and a side margin. */
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		display: flex;
		flex-direction: column;
		container: calendar-page / inline-size;
		background: var(--color-bg);
		color: var(--color-text);
		line-height: 1.5;
	}
	.page {
		/* Exactly the height the page has: a short window shrinks the day card, which
		   scrolls by itself, instead of the page scrolling (DESIGN.md rule 4's principle). */
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.month {
		flex: 1 1 auto;
		display: grid;
		grid-template: auto auto 1fr / minmax(0, 1fr);
		padding: 0.75rem 0.75rem 0;
	}
	header {
		display: flex;
		flex-wrap: wrap;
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
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}
	.now {
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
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
		line-height: 1.25;
	}
	.sum b {
		/* Too long for one line, the time moves down as a whole. */
		white-space: nowrap;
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
		box-sizing: border-box;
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
		width: max-content;
		max-width: calc(100vw - 1.5rem);
		padding: 0 0.5rem 0 1.25rem;
		border-radius: 1.5rem;
		background: var(--color-text);
		color: var(--color-surface);
		font-weight: 600;
		white-space: nowrap;
		box-shadow: 0 8px 24px var(--color-lift);
	}
	@media (min-width: 700px) {
		.toast {
			bottom: 1rem;
		}
	}
	.toast span {
		min-width: 0;
		padding: 0.5rem 0;
		white-space: normal;
		text-wrap: balance;
	}
	.toast button {
		min-height: 44px;
		padding: 0 0.9rem;
		border: 0;
		background: none;
		color: var(--color-surface);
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
