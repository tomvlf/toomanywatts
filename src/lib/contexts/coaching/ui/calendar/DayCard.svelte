<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type {
		CalendarDayView,
		CalendarItem
	} from '$lib/contexts/coaching/application/queries/calendar-month';
	import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
	import { hours } from '$lib/shared-kernel/format';
	import type { EffortBlock } from '$lib/shared-kernel/effort';
	import { dayName, longDate, shortDay } from './format';
	import EffortShape from '$lib/ui/effort/EffortShape.svelte';
	import { messages } from '../messages';

	/**
	 * The chosen day's card: its name, every item with its second line and workout shape,
	 * and the one or two things you can do with the day. A section with an aria-label, not
	 * a live region: the grid button already says the day.
	 */
	let {
		day,
		today,
		planned,
		daysLeft,
		start,
		coachOffers,
		note,
		workout,
		saving,
		insidePlan,
		intervalsLine,
		onstart,
		onmove,
		onskip,
		onrestore,
		onremove,
		onunlink,
		onadd
	}: {
		/** The day to show. */
		day: CalendarDayView;
		/** Today. */
		today: string;
		/** A plan exists and has not run out; a plan over is "as without a plan". */
		planned: boolean;
		/** Days from today to the goal day; null without a goal. */
		daysLeft: number | null;
		/** The coach's offered session for today, with its plan. */
		start: { planId: string; sessionId: string } | null;
		/** The coach offers a session today; without one, a planned day reads the note. */
		coachOffers: boolean;
		/** What the coach says about today. */
		note: CoachNote | null;
		/** Reads the name and the shape of a workout. */
		workout: (
			id: string
		) => Promise<{ title: string | null; blocks: readonly EffortBlock[] | null }>;
		/** A save is in flight; every change button stays disabled until it ends. */
		saving: boolean;
		/** The chosen day falls inside the plan's own first and last day. */
		insidePlan: boolean;
		/** The Intervals.icu line, at the bottom of a card whose day has such a workout. */
		intervalsLine: Snippet | undefined;
		/** Called to start the session. */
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
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** Whether the card shows today. */
	const isToday = $derived(day.date === today);
	/** Only a planned workout from today on can change; a past day is a fact. */
	const canChange = $derived(planned && day.date >= today);
	/** A free day inside the plan, today or later, offers Add. */
	const canAdd = $derived(
		planned && insidePlan && day.date >= today && day.items.length === 0 && !day.goal
	);
	/** The planned item the coach's note belongs to, on today's card only. */
	const noteItem = $derived(
		isToday ? (day.items.find((item) => item.state === 'planned')?.key ?? null) : null
	);
	/** Whether the day has a workout that is still to come. */
	const hasPlanned = $derived(day.items.some((item) => item.state === 'planned'));
	/** Whether the card has any button of its own. */
	const acts = $derived(
		(isToday && start != null) ||
			(isToday && start == null && hasPlanned) ||
			canAdd ||
			(!planned && day.date >= today)
	);

	/** "Planned 1 h 15" when a done item's planned and done minutes differ. */
	const plannedDiffers = (item: CalendarItem) =>
		item.plannedMinutes != null &&
		item.minutes != null &&
		Math.round(item.plannedMinutes) !== Math.round(item.minutes);

	/** The second line of a session item, per the plan's table. */
	function sessionLine(item: CalendarItem, title: string | null): string | null {
		if (item.key === noteItem && !coachOffers && note) return note.text;
		switch (item.state) {
			case 'done': {
				const parts = [
					title,
					plannedDiffers(item) ? m.planned_hours(hours(item.plannedMinutes)) : null
				];
				return parts.filter(Boolean).join('. ') || null;
			}
			case 'planned':
				return title;
			case 'held':
				return m.held_back;
			case 'open':
				return m.not_recorded;
			case 'missed':
				return m.not_done;
			case 'skipped':
				return m.skipped;
			default:
				return null;
		}
	}

	/** The second line reads the coach's warn note itself. */
	const lineIsWarn = (item: CalendarItem) =>
		item.key === noteItem && !coachOffers && note?.tone === 'warn';

	/** The warn note under the workout, when the second line does not already read it. */
	const underNote = (item: CalendarItem) =>
		item.key === noteItem && coachOffers && note?.tone === 'warn' ? note.text : null;

	/** The actions one session item offers, per the plan's card table. */
	const ACT_LABEL = $derived({
		move: m.act_move,
		skip: m.act_skip,
		remove: m.act_remove,
		restore: m.act_restore,
		unlink: m.act_unlink
	} as const);
	/** One of the actions. */
	type Act = keyof typeof ACT_LABEL;
	/** Which actions a workout offers now. */
	function itemActs(item: CalendarItem): Act[] {
		if (!item.session) return [];
		if (item.state === 'planned' && canChange)
			return item.session.added ? ['move', 'remove'] : ['move', 'skip'];
		if (item.state === 'skipped' && canChange) return ['restore'];
		if (item.state === 'done' && item.session.autoMatched) return ['unlink'];
		return [];
	}
	/** Does the chosen action. */
	function run(act: Act, item: CalendarItem) {
		if (act === 'move') onmove(item);
		else if (act === 'skip') onskip(item);
		else if (act === 'remove') onremove(item);
		else if (act === 'restore') onrestore(item);
		else onunlink(item);
	}
</script>

<section class="card" aria-label={longDate(day.date)}>
	<!-- The card's middle scrolls by itself when the window is short; the day's actions
	     stay pinned under it, so Start never falls below the first screen. -->
	<div class="scroll">
		<p class="when">{dayName(day.date, today)}</p>
		{#each day.items as item (item.key)}
			{#if item.session}
				{#await workout(item.session.workoutId) then found}
					{const line = $derived(sessionLine(item, found.title))}
					<div class="item">
						<div class="line">
							<h2>
								{#if item.state === 'done'}
									<span class="tick">
										<svg
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="3.4"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
										>
											<path d="M5 12.500l4.500 4.500L19 7.500" />
										</svg>
									</span>
								{/if}
								{#if item.activityId}
									<a href={resolve('/activity/[id]', { id: item.activityId })}>{item.name}</a>
								{:else}
									<a href={resolve('/workout/[id]', { id: item.session.workoutId })}>{item.name}</a>
								{/if}
							</h2>
							<b>{hours(item.minutes)}</b>
						</div>
						{#if line}<p class={{ note: lineIsWarn(item) }}>{line}</p>{/if}
						{#if item.session.movedFrom}
							<p class="moved">{m.moved_from(shortDay(item.session.movedFrom))}</p>
						{/if}
						{#if found.blocks?.length}
							<div class="shape"><EffortShape blocks={found.blocks} gap={2} /></div>
						{/if}
						{#if underNote(item)}<p class="note">{underNote(item)}</p>{/if}
						{#if itemActs(item).length}
							<div class="item-acts">
								{#each itemActs(item) as act (act)}
									<button
										type="button"
										class="tool"
										disabled={saving}
										aria-label={m.act_aria(ACT_LABEL[act], item.name.toLowerCase())}
										onclick={() => run(act, item)}
									>
										{ACT_LABEL[act]}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/await}
			{:else}
				<div class="item">
					<div class="line">
						<h2>
							{#if item.state === 'done'}
								<span class="tick">
									<svg
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="3.4"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
									>
										<path d="M5 12.500l4.500 4.500L19 7.500" />
									</svg>
								</span>
							{/if}
							{#if item.activityId}
								<a href={resolve('/activity/[id]', { id: item.activityId })}>{item.name}</a>
							{:else}
								{item.name}
							{/if}
						</h2>
						<b>{hours(item.minutes)}</b>
					</div>
					{#if item.state === 'elsewhere'}
						<p>
							{m.planned_in_intervals} · <span class="visually-hidden">{m.load_low}</span>
							{item.load == null ? '--' : Math.round(item.load)}
						</p>
					{:else if item.simulated}
						<p>{m.simulated}</p>
					{/if}
				</div>
			{/if}
		{/each}
		{#if day.goal}
			<div class="item">
				<div class="line">
					<h2>{day.goal}</h2>
					{#if daysLeft != null && daysLeft >= 0}
						<b>{daysLeft === 0 ? m.today : m.days_count(daysLeft)}</b>
					{/if}
				</div>
			</div>
		{/if}
		{#if !day.items.length && !day.goal}
			<div class="item">
				<h2>{day.date < today || planned ? m.rest : m.nothing_planned}</h2>
			</div>
		{/if}
	</div>
	{#if acts}
		<div class="acts">
			{#if isToday && start}
				<button type="button" class="go" onclick={onstart} disabled={saving}>
					<svg width="14" height="16" viewBox="0 0 14 16" fill="currentColor" aria-hidden="true">
						<path d="M1 1.500v13L13 8z" />
					</svg>
					{m.start}
				</button>
			{/if}
			{#if isToday && !start && hasPlanned}
				<a class="go quiet" href={resolve('/coach')}>{m.coach}</a>
			{/if}
			{#if canAdd}
				<button type="button" class="go quiet" onclick={onadd} disabled={saving}>{m.add}</button>
			{/if}
			{#if !planned && day.date >= today}
				<a class="go quiet" href={resolve('/coach')}>{m.make_plan}</a>
			{/if}
		</div>
	{/if}
	{#if intervalsLine && day.items.some((item) => item.state === 'elsewhere')}
		<div class="intervals-card">{@render intervalsLine()}</div>
	{/if}
</section>

<style>
	.card {
		--title: 1.75rem;
		display: flex;
		flex-direction: column;
		min-height: 0;
		margin-top: 0.75rem;
		padding: 1.1rem 1.25rem 1.25rem;
		border-radius: 26px 26px 0 0;
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: 0 10px 30px var(--color-lift);
	}
	/* The middle gives way first on a short window; the actions below it never move. */
	.scroll {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.when {
		margin: 0;
		max-width: none;
		color: var(--color-muted);
		font-weight: 550;
	}
	.item + .item {
		margin-top: 0.9rem;
	}
	.line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
	h2 {
		margin: 0;
		font-size: var(--title);
		font-weight: 750;
		line-height: 1.08;
		letter-spacing: -0.02em;
	}
	h2 a {
		display: inline;
		min-height: 0;
		color: inherit;
		font-weight: inherit;
		text-decoration: none;
	}
	h2 a:hover {
		text-decoration: underline;
	}
	.line b {
		font-size: calc(var(--title) * 0.86);
		font-weight: 700;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.item p {
		margin: 0;
		max-width: none;
		color: var(--color-muted);
	}
	/* The coach's note stands out in ink. */
	.item p.note {
		color: var(--color-text);
	}
	.tick {
		display: inline-grid;
		place-items: center;
		width: 1em;
		height: 1em;
		margin-right: 0.3em;
		border-radius: 50%;
		background: var(--color-text);
		color: var(--color-surface);
		vertical-align: -0.12em;
	}
	.tick svg {
		width: 0.7em;
		height: 0.7em;
	}
	.acts {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin-top: 1rem;
	}
	.item-acts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin-top: 0.6rem;
	}
	.tool {
		min-height: 44px;
		padding: 0 1.1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font: inherit;
		font-size: 0.9375rem;
		font-weight: 650;
		cursor: pointer;
	}
	.tool:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.acts .go:first-child {
		flex: 1 1 auto;
	}
	.acts .go {
		flex: 0 1 auto;
	}
	.intervals-card {
		flex: none;
		margin-top: 1rem;
		color: var(--color-muted);
	}
	/* On a phone the card keeps enough room for its words and actions; when even that
	   does not fit beside the month, the page scrolls instead of squeezing the card. */
	@container calendar-page (max-width: 899px) {
		.card {
			box-sizing: border-box;
			min-height: 10rem;
		}
	}
	/* On desktop the same line stands under the grid, not on the card. */
	@container calendar-page (min-width: 900px) {
		.intervals-card {
			display: none;
		}
	}
	@media (max-height: 700px) {
		.card {
			padding-block: 0.7rem;
		}
		.acts {
			margin-top: 0.6rem;
		}
	}
	@container calendar-page (min-width: 900px) {
		.card {
			--title: 2.25rem;
			flex: 0 0 25rem;
			margin: 0;
			padding: 2.5rem 2rem;
			border-radius: 0;
		}
		.acts {
			margin-top: 2rem;
		}
	}
</style>
