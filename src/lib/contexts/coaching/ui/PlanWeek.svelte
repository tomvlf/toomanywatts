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

	/**
	 * One Monday-to-Sunday week of the plan: planned sessions with their status in words and a
	 * coloured edge, done activities linking to their detail, and a planned-against-done summary.
	 * Seven columns from 700 px of room, a day list below that. The page supplies each session's
	 * workout (title, tile, actions) through `session`, so Coaching never copies a workout.
	 */
	let {
		week,
		heading,
		session
	}: {
		week: PlanCalendarWeek;
		heading: string;
		session?: Snippet<[PlanCalendarSession, PlanCalendarDay]>;
	} = $props();

	const STATUS: Record<PlanCalendarSession['status'], string> = {
		planned: 'Planned',
		completed: 'Done',
		missed: 'Missed',
		withheld: 'Held back'
	};
	const dayName = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	const minutes = (value: number | null) => (value == null ? '--' : `${Math.round(value)} min`);
	const load = (value: number | null) => (value == null ? '--' : `${Math.round(value)}`);
	/** A sum with missing items says so, rather than passing for the full total. */
	function summary(totals: CalendarTotals) {
		const parts = [`${minutes(totals.minutes)}`, `load ${load(totals.tss)}`];
		const gaps = [
			totals.minutesMissing && `${totals.minutesMissing} without time`,
			totals.tssMissing && `${totals.tssMissing} without load`
		].filter(Boolean);
		return parts.join(' · ') + (gaps.length ? ` (${gaps.join(', ')})` : '');
	}
	const id = $props.id();
</script>

<section class="week" aria-labelledby="{id}-heading">
	<h3 id="{id}-heading">{heading}</h3>
	<ol class="days">
		{#each week.days as day (day.date)}
			{@const empty = !day.sessions.length && !day.activities.length && !day.goal}
			<li
				class="day"
				class:today={day.today}
				class:empty
				aria-current={day.today ? 'date' : undefined}
			>
				<p class="date">
					<time datetime={day.date}>{dayName(day.date)}</time>{#if day.today}<span class="badge">
							Today
						</span>{/if}
				</p>
				{#if day.goal}
					<p class="goal">Goal: {day.goal.name} ({day.goal.priority})</p>
				{/if}
				{#each day.sessions as planned (planned.id)}
					<div class="session" data-status={planned.status}>
						<p class="status">
							{STATUS[planned.status]} · {sportLabel(planned.sport)}
							{planned.intensity === 'hard' ? 'hard' : 'easy'}
						</p>
						<p class="numbers">
							{minutes(planned.minutes)} · load {load(planned.estimatedTss)}
						</p>
						{@render session?.(planned, day)}
					</div>
				{/each}
				{#each day.activities as done (done.id)}
					<a class="done" href={resolve('/activity/[id]', { id: done.id })}>
						{done.simulated ? 'Simulated' : 'Done'}: {sportLabel(done.sport)}
						{minutes(done.durationMinutes)} · load {load(done.tss)}
					</a>
				{/each}
				{#if empty}<p class="rest">Nothing planned</p>{/if}
			</li>
		{/each}
	</ol>
	<dl class="summary">
		<div>
			<dt>Planned</dt>
			<dd>{week.planned.count ? summary(week.planned) : '--'}</dd>
		</div>
		<div>
			<dt>Done</dt>
			<dd>{week.done.count ? summary(week.done) : '--'}</dd>
		</div>
		{#if week.planned.count}
			<div>
				<dt>Sessions</dt>
				<dd>
					{week.completed} done, {week.missed} missed{week.withheld
						? `, ${week.withheld} held back`
						: ''} of {week.planned.count}
				</dd>
			</div>
		{/if}
	</dl>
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
	.days {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.4rem;
	}
	.day {
		min-width: 0;
		padding: 0.5rem;
		border: 1px solid var(--color-border-soft);
		border-radius: 0.4rem;
		background: var(--color-surface);
	}
	.day.today {
		border: 2px solid var(--color-focus);
	}
	.day p {
		margin: 0 0 0.3rem;
	}
	.date {
		font-weight: 600;
		display: flex;
		gap: 0.4rem;
		align-items: baseline;
	}
	.badge {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--color-text-strong);
	}
	.goal {
		font-weight: 600;
		color: var(--color-warn-text);
	}
	.session {
		border-left: 4px solid var(--action);
		padding: 0.25rem 0 0.25rem 0.5rem;
		margin-bottom: 0.4rem;
		overflow-wrap: anywhere;
	}
	.session[data-status='completed'] {
		border-left-color: var(--color-ok);
	}
	.session[data-status='missed'] {
		border-left-color: var(--color-danger);
	}
	.session[data-status='withheld'] {
		border-left-color: var(--color-warn);
	}
	.status {
		font-weight: 600;
	}
	.numbers,
	.rest {
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.done {
		display: block;
		padding: 0.2rem 0;
		min-height: 24px;
		overflow-wrap: anywhere;
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		margin: 0.6rem 0 0;
	}
	.summary div {
		display: flex;
		gap: 0.4rem;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
	}
	/* A phone lists only the days with something on them; the week summary keeps the rest. */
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
		}
	}
</style>
