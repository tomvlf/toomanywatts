<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type {
		CalendarTotals,
		PlanCalendarDay,
		PlanCalendarSession,
		PlanCalendarWeek
	} from '../application/queries/plan-calendar';
	import { sportLabel } from '../application/dto';
	import SportGlyph from './SportGlyph.svelte';

	/**
	 * One Monday-to-Sunday week of the plan as a row of day columns and a week column.
	 * Each day heads with its done-against-planned time; planned sessions are cards with their
	 * status in words, a status dot and a coloured edge; done activities link to their detail.
	 * The week column sums time, load and session statuses with progress bars and a day-by-day
	 * load strip. Seven columns from 700 px of room, a day list below that. `compact` trims the
	 * cards for a month of weeks. The page supplies each session's workout (title, tile,
	 * actions) through `session`, so Coaching never copies a workout.
	 */
	let {
		week,
		heading,
		session,
		compact = false,
		hideHeading = false
	}: {
		week: PlanCalendarWeek;
		heading: string;
		session?: Snippet<[PlanCalendarSession, PlanCalendarDay]>;
		compact?: boolean;
		/** Keep the heading for assistive technology only, when the page already shows it. */
		hideHeading?: boolean;
	} = $props();

	const STATUS: Record<PlanCalendarSession['status'], string> = {
		planned: 'Planned',
		completed: 'Done',
		missed: 'Missed',
		withheld: 'Held back'
	};
	const weekday = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			weekday: 'short',
			timeZone: 'UTC'
		});
	const dayOfMonth = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	const minutes = (value: number | null) => (value == null ? '--' : `${Math.round(value)} min`);
	const bare = (value: number | null) => (value == null ? '--' : `${Math.round(value)}`);
	const partial = (totals: CalendarTotals, missing: number) =>
		missing ? ` (${missing} of ${totals.count} unknown)` : '';

	/** "50 / 60 min" when both exist, else whichever side the day has, never a made-up zero. */
	function daySum(day: PlanCalendarDay): string {
		const planned = day.planned.count ? day.planned.minutes : undefined;
		const done = day.done.count ? day.done.minutes : undefined;
		if (planned !== undefined && done !== undefined) return `${bare(done)} / ${minutes(planned)}`;
		if (planned !== undefined) return `${minutes(planned)} planned`;
		if (done !== undefined) return `${minutes(done)} done`;
		return '';
	}

	/** Done as a share of planned, clamped to the bar; null when either side is unknown. */
	function share(done: number | null, planned: number | null): number | null {
		if (done == null || planned == null || planned <= 0) return null;
		return Math.min(1, done / planned);
	}

	/** Each day's done and planned load against the week's largest, for the load strip. */
	const strip = $derived.by(() => {
		const most = Math.max(
			1,
			...week.days.map((day) => Math.max(day.planned.tss ?? 0, day.done.tss ?? 0))
		);
		return week.days.map((day) => ({
			date: day.date,
			planned: (day.planned.tss ?? 0) / most,
			done: (day.done.tss ?? 0) / most
		}));
	});
	const timeShare = $derived(share(week.done.minutes, week.planned.minutes));
	const loadShare = $derived(share(week.done.tss, week.planned.tss));
	const id = $props.id();
</script>

<section class="week" class:compact aria-labelledby="{id}-heading">
	<h3 id="{id}-heading" class:visually-hidden={hideHeading}>{heading}</h3>
	<div class="row">
		<ol class="days">
			{#each week.days as day (day.date)}
				{@const empty = !day.sessions.length && !day.activities.length && !day.goal}
				{@const sum = daySum(day)}
				<li
					class="day"
					class:today={day.today}
					class:empty
					aria-current={day.today ? 'date' : undefined}
				>
					<p class="date">
						<time datetime={day.date}>
							{weekday(day.date)}
							{dayOfMonth(day.date)}
						</time>{#if day.today}<span class="badge">Today</span>{/if}
						{#if sum}<span class="day-sum">{sum}</span>{/if}
					</p>
					{#if day.goal}
						<p class="card goal">Goal: {day.goal.name} ({day.goal.priority})</p>
					{/if}
					{#each day.sessions as planned (planned.id)}
						<div class="card session" data-status={planned.status}>
							<p class="status">
								<span class="dot" aria-hidden="true"></span>
								<SportGlyph sport={planned.sport} />
								{STATUS[planned.status]} · {sportLabel(planned.sport)}
								{planned.intensity === 'hard' ? 'hard' : 'easy'}
							</p>
							{@render session?.(planned, day)}
							<p class="numbers">
								{minutes(planned.minutes)} · load {bare(planned.estimatedTss)}
							</p>
						</div>
					{/each}
					{#each day.activities as done (done.id)}
						<a class="card done" href={resolve('/activity/[id]', { id: done.id })}>
							<span class="status">
								<SportGlyph sport={done.sport} />
								{done.simulated ? 'Simulated' : 'Done'}: {sportLabel(done.sport)}
							</span>
							<span class="numbers">
								{minutes(done.durationMinutes)} · load {bare(done.tss)}
							</span>
						</a>
					{/each}
					{#if empty}<p class="rest" class:visually-hidden={compact}>Nothing planned</p>{/if}
				</li>
			{/each}
		</ol>
		<aside class="totals" aria-label="Week {week.week} totals">
			<p class="week-number">W{week.week}</p>
			<dl>
				<div class="total">
					<dt>Time</dt>
					<dd>
						{#if week.planned.count}
							{bare(week.done.minutes)} / {minutes(week.planned.minutes)}{partial(
								week.planned,
								week.planned.minutesMissing
							)}
						{:else if week.done.count}
							{minutes(week.done.minutes)} done{partial(week.done, week.done.minutesMissing)}
						{:else}--{/if}
					</dd>
					{#if timeShare !== null}
						<span class="bar" aria-hidden="true">
							<span style:width="{timeShare * 100}%"></span>
						</span>
					{/if}
				</div>
				<div class="total">
					<dt>Load</dt>
					<dd>
						{#if week.planned.count}
							{bare(week.done.tss)} / {bare(week.planned.tss)}{partial(
								week.planned,
								week.planned.tssMissing
							)}
						{:else if week.done.count}
							{bare(week.done.tss)} done{partial(week.done, week.done.tssMissing)}
						{:else}--{/if}
					</dd>
					{#if loadShare !== null}
						<span class="bar" aria-hidden="true">
							<span style:width="{loadShare * 100}%"></span>
						</span>
					{/if}
				</div>
				{#if week.planned.count}
					<div class="total">
						<dt>Sessions</dt>
						<dd>
							{week.completed} done, {week.missed} missed{week.withheld
								? `, ${week.withheld} held back`
								: ''} of {week.planned.count}
						</dd>
					</div>
				{/if}
			</dl>
			<!-- Day-by-day load; the day headers and totals above carry the same numbers in text. -->
			<div class="strip" aria-hidden="true" hidden={!strip.some((bar) => bar.planned || bar.done)}>
				{#each strip as bar (bar.date)}
					<span class="slot">
						<span class="planned" style:height="{bar.planned * 100}%"></span>
						<span class="done-bar" style:height="{bar.done * 100}%"></span>
					</span>
				{/each}
			</div>
		</aside>
	</div>
</section>

<style>
	.week {
		container-type: inline-size;
		margin-block: 1rem 1.5rem;
	}
	h3 {
		margin: 0 0 0.5rem;
		font-size: 1.05rem;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	p {
		margin: 0;
	}
	.row {
		display: grid;
		border: 1px solid var(--color-border-soft);
		border-radius: 0.5rem;
		background: var(--color-surface);
		overflow: hidden;
	}
	.days {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.day {
		min-width: 0;
		padding: 0.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		border-bottom: 1px solid var(--color-border-soft);
	}
	.day.today {
		background: var(--color-action-soft);
	}
	.date {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 0.4rem;
		align-items: baseline;
		font-weight: 600;
		color: var(--color-text-strong);
	}
	.badge {
		font-size: 0.8rem;
		padding: 0 0.35rem;
		border-radius: 0.25rem;
		background: var(--action);
		color: var(--color-on-action);
	}
	.day-sum {
		flex-basis: 100%;
		font-size: 0.85rem;
		font-weight: 400;
		color: var(--color-muted);
	}
	.card {
		display: block;
		min-width: 0;
		padding: 0.35rem 0.45rem;
		border-radius: 0.35rem;
		border: 1px solid var(--color-border-soft);
		border-left: 4px solid var(--action);
		background: var(--color-surface-raised);
		overflow-wrap: anywhere;
		font-size: 0.9rem;
	}
	.card :global(p) {
		margin: 0.15rem 0;
	}
	.status {
		display: block;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--color-text-strong);
	}
	.dot {
		display: inline-block;
		margin-inline-end: 0.15rem;
		vertical-align: 0.05em;
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--action);
	}
	.session[data-status='completed'] {
		border-left-color: var(--color-ok);
		background: var(--color-ok-soft);
	}
	.session[data-status='completed'] .dot {
		background: var(--color-ok);
	}
	.session[data-status='missed'] {
		border-style: dashed dashed dashed solid;
		border-left-color: var(--color-danger);
		background: var(--color-surface-sunken);
	}
	.session[data-status='missed'] .dot {
		background: var(--color-danger);
	}
	.session[data-status='withheld'] {
		border-left-color: var(--color-warn);
		background: var(--color-warn-soft);
	}
	.session[data-status='withheld'] .dot {
		background: var(--color-warn);
	}
	.numbers,
	.rest {
		display: block;
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	.done .numbers {
		font-weight: 400;
	}
	.done {
		min-height: 24px;
		border-left-color: var(--color-ok);
		text-decoration: none;
		color: var(--color-text);
	}
	.done:hover .status,
	.done:focus-visible .status {
		text-decoration: underline;
	}
	.goal {
		border-left-color: var(--color-warn);
		background: var(--color-warn-tint);
		color: var(--color-warn-text);
		font-weight: 600;
	}
	.totals {
		padding: 0.5rem 0.6rem 0.6rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		background: var(--color-surface-sunken);
	}
	.week-number {
		font-weight: 700;
		color: var(--color-text-strong);
	}
	.totals dl {
		margin: 0;
		display: grid;
		gap: 0.45rem;
	}
	.total {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.15rem 0.5rem;
		font-size: 0.9rem;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
		text-align: end;
	}
	.bar {
		grid-column: 1 / -1;
		height: 0.35rem;
		border-radius: 0.2rem;
		background: var(--color-neutral-soft);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--action);
	}
	.strip[hidden] {
		display: none;
	}
	.strip {
		max-width: 14rem;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.2rem;
		height: 2rem;
		align-items: end;
	}
	.slot {
		position: relative;
		height: 100%;
	}
	.slot span {
		position: absolute;
		inset: auto 0 0;
		border-radius: 0.1rem;
	}
	.planned {
		border: 1px solid var(--color-border-strong);
	}
	.done-bar {
		background: var(--color-ok);
	}
	.compact .card {
		padding: 0.25rem 0.35rem;
		font-size: 0.85rem;
	}
	/* A phone lists only the days with something on them; the week column keeps the rest. */
	@container (max-width: 699px) {
		.day.empty:not(.today) {
			display: none;
		}
	}
	@container (min-width: 700px) {
		.days {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
		.day {
			min-height: 7rem;
			border-bottom: none;
			border-inline-end: 1px solid var(--color-border-soft);
		}
		.compact .day {
			min-height: 5rem;
		}
		/* Below the days, the week column becomes one band: number, totals, then the strip. */
		.totals {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem 1.5rem;
			border-top: 1px solid var(--color-border-soft);
		}
		.totals dl {
			flex: 1 1 24rem;
			grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
			gap: 0.45rem 1.5rem;
		}
		.strip {
			width: 7.5rem;
		}
	}
	@container (min-width: 1100px) {
		.row {
			grid-template-columns: minmax(0, 1fr) 11rem;
		}
		.totals {
			flex-direction: column;
			align-items: stretch;
			border-top: none;
		}
		.totals dl {
			flex: none;
			grid-template-columns: none;
		}
		.strip {
			width: auto;
		}
	}
</style>
