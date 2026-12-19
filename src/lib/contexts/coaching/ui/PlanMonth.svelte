<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type {
		PlanCalendarDay,
		PlanCalendarSession,
		PlanCalendarWeek
	} from '../application/queries/plan-calendar';
	import { sportLabel } from '../application/dto';
	import SportGlyph from './SportGlyph.svelte';

	/**
	 * A month of the plan as one calendar grid: weekday columns, one row per Monday-to-Sunday
	 * week and a week column with done-against-planned time and load. Each day holds small
	 * status-coloured chips (status in words for assistive technology and a mark beside the
	 * colour) for planned sessions, done activities and the goal; days of the neighbouring
	 * months are dimmed. Below 700 px of room a day shows coloured dots only, and its number
	 * opens that week. The page names each session's workout through `label`, and may add
	 * read-only items to a day through `extra`, so Coaching never copies a workout.
	 */
	let {
		weeks,
		month,
		caption,
		label,
		extra,
		onweek
	}: {
		weeks: readonly PlanCalendarWeek[];
		/** The shown month, YYYY-MM; other days are dimmed. */
		month: string;
		caption: string;
		label?: Snippet<[PlanCalendarSession]>;
		extra?: Snippet<[PlanCalendarDay]>;
		/** Opens a week in place; the day number still links to it without script. */
		onweek?: (start: string) => void;
	} = $props();

	const STATUS: Record<PlanCalendarSession['status'], string> = {
		planned: 'Planned',
		completed: 'Done',
		missed: 'Missed',
		withheld: 'Held back'
	};
	const MARK: Record<PlanCalendarSession['status'], string> = {
		planned: '',
		completed: '✓',
		missed: '✕',
		withheld: '–'
	};
	const weekday = (date: string, style: 'short' | 'long') =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			weekday: style,
			timeZone: 'UTC'
		});
	const fullDate = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: 'UTC'
		});
	const shortMonth = (date: string) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
			month: 'short',
			timeZone: 'UTC'
		});
	const minutes = (value: number | null) => (value == null ? '--' : `${Math.round(value)} min`);
	const bare = (value: number | null) => (value == null ? '--' : `${Math.round(value)}`);

	function share(done: number | null, planned: number | null): number | null {
		if (done == null || planned == null || planned <= 0) return null;
		return Math.min(1, done / planned);
	}
	/** "95 / 240 min" against a plan, "95 min done" without one, `--` when the week is empty. */
	const time = (week: PlanCalendarWeek) =>
		week.planned.count
			? `${bare(week.done.minutes)} / ${minutes(week.planned.minutes)}`
			: week.done.count
				? `${minutes(week.done.minutes)} done`
				: '--';
	const load = (week: PlanCalendarWeek) =>
		week.planned.count
			? `${bare(week.done.tss)} / ${bare(week.planned.tss)}`
			: week.done.count
				? `${bare(week.done.tss)} done`
				: '--';
	/** What the day holds, read out on a phone, where the chips become dots. */
	function summary(day: PlanCalendarDay): string {
		const parts = [
			...day.sessions.map((s) => `${STATUS[s.status]} ${sportLabel(s.sport)}`),
			...day.activities.map((a) => `${a.simulated ? 'Simulated' : 'Done'} ${sportLabel(a.sport)}`),
			...(day.goal ? [`Goal ${day.goal.name}`] : [])
		];
		return parts.join(', ');
	}
	const id = $props.id();
</script>

<div class="frame">
	<table class="month" aria-labelledby="{id}-caption">
		<caption id="{id}-caption" class="visually-hidden">{caption}</caption>
		<thead>
			<tr>
				{#each weeks[0]?.days ?? [] as day (day.date)}
					<th scope="col">
						<abbr title={weekday(day.date, 'long')}>{weekday(day.date, 'short')}</abbr>
					</th>
				{/each}
				<th scope="col" class="week-head">Week</th>
			</tr>
		</thead>
		<tbody>
			{#each weeks as week (week.start)}
				{@const timeShare = share(week.done.minutes, week.planned.minutes)}
				<tr>
					{#each week.days as day (day.date)}
						{@const outside = !day.date.startsWith(month)}
						{@const number = Number(day.date.slice(8))}
						{@const said = summary(day)}
						<td class="day" class:outside class:today={day.today}>
							<a
								class="number"
								href={resolve(`/calendar?week=${week.start}`)}
								aria-current={day.today ? 'date' : undefined}
								aria-label={fullDate(day.date)}
								onclick={(event) => {
									if (!onweek) return;
									event.preventDefault();
									onweek(week.start);
								}}
							>
								{number === 1 || (outside && day === week.days[0])
									? `${number} ${shortMonth(day.date)}`
									: number}
							</a>
							{#if said}
								<span class="dots">
									<span class="visually-hidden">{said}</span>
									{#if day.goal}<span class="dot goal-dot" aria-hidden="true"></span>{/if}
									{#each day.sessions as planned (planned.id)}
										<span class="dot" data-status={planned.status} aria-hidden="true"></span>
									{/each}
									{#each day.activities as done (done.id)}
										<span class="dot done-dot" aria-hidden="true"></span>
									{/each}
								</span>
							{/if}
							<ul class="chips">
								{#if day.goal}
									<li class="chip goal">
										<span class="line">Goal: {day.goal.name} ({day.goal.priority})</span>
									</li>
								{/if}
								{#each day.sessions as planned (planned.id)}
									<li class="chip session" data-status={planned.status}>
										<span class="line">
											<SportGlyph sport={planned.sport} />
											<span class="visually-hidden">
												{STATUS[planned.status]}, {sportLabel(planned.sport)}:
											</span>
											<span class="title">{@render label?.(planned)}</span>
											{#if MARK[planned.status]}
												<span class="mark" aria-hidden="true">{MARK[planned.status]}</span>
											{/if}
										</span>
										<span class="meta">
											{minutes(planned.minutes)} · <span class="visually-hidden">load</span>
											{bare(planned.estimatedTss)}{planned.intensity === 'hard' ? ' · hard' : ''}
										</span>
									</li>
								{/each}
								{#each day.activities as done (done.id)}
									<li class="chip done">
										<a href={resolve('/activity/[id]', { id: done.id })}>
											<span class="line">
												<SportGlyph sport={done.sport} />
												<span class="title">
													{done.simulated ? 'Simulated' : 'Done'}: {sportLabel(done.sport)}
												</span>
											</span>
											<span class="meta">
												{minutes(done.durationMinutes)} · <span class="visually-hidden">load</span>
												{bare(done.tss)}
											</span>
										</a>
									</li>
								{/each}
								{@render extra?.(day)}
							</ul>
						</td>
					{/each}
					<td class="week">
						<div role="group" aria-label="Week {week.week} totals">
							<p class="week-number">W{week.week}</p>
							<dl>
								<div>
									<dt>Time</dt>
									<dd>{time(week)}</dd>
								</div>
								<div>
									<dt>Load</dt>
									<dd>{load(week)}</dd>
								</div>
							</dl>
							{#if timeShare !== null}
								<span class="bar" aria-hidden="true">
									<span style:width="{timeShare * 100}%"></span>
								</span>
							{/if}
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.frame {
		container-type: inline-size;
		margin-block: 1rem 1.5rem;
	}
	.month {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		background: var(--color-surface);
		border: 1px solid var(--color-border-soft);
	}
	th {
		padding: 0.35rem 0.4rem;
		font-size: 0.85rem;
		font-weight: 600;
		text-align: start;
		color: var(--color-muted);
		border-bottom: 1px solid var(--color-border-soft);
	}
	abbr {
		text-decoration: none;
	}
	.week-head {
		width: 8.5rem;
	}
	td {
		vertical-align: top;
		padding: 0.3rem;
		border: 1px solid var(--color-border-soft);
	}
	.day {
		height: 6.5rem;
	}
	.day.outside {
		background: var(--color-surface-sunken);
	}
	.day.outside .number {
		color: var(--color-muted);
	}
	.day.today {
		background: var(--color-action-soft);
	}
	.number {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.75rem;
		min-height: 1.75rem;
		padding-inline: 0.25rem;
		border-radius: 0.9rem;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text-strong);
		text-decoration: none;
		white-space: nowrap;
	}
	.number:hover {
		text-decoration: underline;
	}
	.today .number {
		background: var(--action);
		color: var(--color-on-action);
	}
	.chips {
		list-style: none;
		margin: 0.2rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.2rem;
	}
	.chip,
	.chips :global(.chip) {
		min-width: 0;
		padding: 0.15rem 0.3rem;
		border-radius: 0.25rem;
		border-left: 3px solid var(--action);
		background: var(--color-surface-raised);
		font-size: 0.8rem;
		line-height: 1.25;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-width: 0;
		font-weight: 600;
		color: var(--color-text-strong);
	}
	.line :global(svg) {
		flex: none;
		width: 0.85rem;
		height: 0.85rem;
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.title :global(a) {
		color: inherit;
	}
	.mark {
		flex: none;
	}
	.meta {
		display: block;
		color: var(--color-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.session[data-status='completed'] {
		border-left-color: var(--color-ok);
		background: var(--color-ok-soft);
	}
	.session[data-status='missed'] {
		border-left-color: var(--color-danger);
		background: var(--color-surface-sunken);
	}
	.session[data-status='missed'] .title {
		text-decoration: line-through;
	}
	.session[data-status='withheld'] {
		border-left-color: var(--color-warn);
		background: var(--color-warn-soft);
	}
	.done {
		border-left-color: var(--color-ok);
	}
	.done a {
		display: block;
		min-height: 24px;
		color: inherit;
		text-decoration: none;
	}
	.done a:hover .title,
	.done a:focus-visible .title {
		text-decoration: underline;
	}
	.goal {
		border-left-color: var(--color-warn);
		background: var(--color-warn-tint);
	}
	.goal .line {
		color: var(--color-warn-text);
		white-space: normal;
	}
	.dots {
		display: none;
	}
	.week {
		background: var(--color-surface-sunken);
		font-size: 0.8rem;
	}
	.week p,
	.week dl {
		margin: 0;
	}
	.week-number {
		font-weight: 700;
		color: var(--color-text-strong);
	}
	.week dl div {
		display: flex;
		justify-content: space-between;
		gap: 0.25rem;
	}
	.week dt {
		font-weight: 600;
	}
	.week dd {
		margin: 0;
		text-align: end;
	}
	.bar {
		display: block;
		margin-top: 0.3rem;
		height: 0.3rem;
		border-radius: 0.15rem;
		background: var(--color-neutral-soft);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--action);
	}
	/* A phone shows each day as its number and coloured dots; the number opens that week. */
	@container (max-width: 699px) {
		th {
			padding: 0.25rem 0.1rem;
			text-align: center;
		}
		.week-head {
			width: 3rem;
		}
		td {
			padding: 0.15rem;
			text-align: center;
		}
		.day {
			height: 3.25rem;
		}
		.number {
			min-width: 1.75rem;
			padding-inline: 0;
			font-size: 0.85rem;
			white-space: normal;
		}
		.chips,
		.week dl {
			display: none;
		}
		.dots {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 0.15rem;
			margin-top: 0.15rem;
		}
		.dot {
			width: 0.45rem;
			height: 0.45rem;
			border-radius: 50%;
			background: var(--action);
		}
		.dot[data-status='completed'],
		.done-dot {
			background: var(--color-ok);
		}
		.dot[data-status='missed'] {
			background: var(--color-danger);
		}
		.dot[data-status='withheld'],
		.goal-dot {
			background: var(--color-warn);
		}
	}
</style>
