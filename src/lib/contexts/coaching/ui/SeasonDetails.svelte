<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type {
		AppliedRule,
		GoalAssessment,
		PlanningEvidence,
		PlanPreviewWeek,
		SetupSeason
	} from '../application/dto';
	import { hours } from '$lib/shared-kernel/format';
	import { phaseTitle, weekRange, wholeMinutes } from './season-chart';
	import { messages } from './messages';

	/**
	 * The numbers behind the climb, closed until asked for: totals, what the goal asks for beside
	 * what the athlete did and what this plan schedules, the coach's own notes, and every week.
	 */
	let {
		season,
		confidence,
		assessment = null,
		most = null,
		recent = [],
		notes = []
	}: {
		/** The season. */
		season: SetupSeason;
		/** How sure the coach is. */
		confidence: GoalAssessment['confidence'];
		/** For an event: required and demonstrated capacity. */
		assessment?: GoalAssessment | null;
		/** Without an event: the minutes of all training days together. */
		most?: number | null;
		/** Recent weekly minutes per sport; null when there is no saved history. */
		recent?: readonly { noun: string; minutes: PlanningEvidence['recentWeeklyMinutes'] }[];
		/** The coach's remarks. */
		notes?: readonly AppliedRule[];
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The weeks of the season. */
	const weeks = $derived(season.weeks);
	/** Minutes as hours in words; "--" when unknown. */
	const say = (minutes: number | null | undefined) => (minutes == null ? '--' : hours(minutes));
	/** All minutes together. */
	const total = $derived(weeks.reduce((sum, week) => sum + week.scheduledMinutes, 0));
	/** All hard sessions together. */
	const hard = $derived(weeks.reduce((sum, week) => sum + week.hardSessions, 0));
	/** What the goal asks, what the athlete did and what the plan gives, side by side. */
	const capacity = $derived(
		assessment && [
			{
				label: m.biggest_week,
				goal: assessment.required.weeklyMinutes,
				now: assessment.demonstrated.weeklyMinutes,
				plan: season.peak?.minutes
			},
			{
				label: m.longest_session,
				goal: assessment.required.longestSessionMinutes,
				now: assessment.demonstrated.longestSessionMinutes,
				plan: season.longestMinutes
			},
			{
				label: m.hard_minutes_week,
				goal: assessment.required.intensityMinutes,
				now: assessment.demonstrated.intensityMinutes,
				plan: season.peak && Math.max(...weeks.map((week) => week.hardMinutes))
			}
		]
	);

	/** What the table can be sorted by. */
	type SortKey = keyof Pick<
		PlanPreviewWeek,
		'number' | 'phase' | 'targetMinutes' | 'scheduledMinutes' | 'hardMinutes' | 'sessions'
	>;
	/** The column the table is sorted by. */
	let sortKey = $state<SortKey>('number');
	/** Whether the smallest comes first. */
	let ascending = $state(true);
	/** The weeks in the chosen order. */
	const sorted = $derived(
		[...weeks].sort((a, b) => {
			const left = sortKey === 'phase' ? phaseTitle(a.phase) : a[sortKey];
			const right = sortKey === 'phase' ? phaseTitle(b.phase) : b[sortKey];
			const order = left < right ? -1 : left > right ? 1 : a.number - b.number;
			return ascending ? order : -order;
		})
	);
	/** Sorts by another column, or turns the order around. */
	function sortBy(key: SortKey) {
		ascending = sortKey === key ? !ascending : key === 'number' || key === 'phase';
		sortKey = key;
	}
	/** The columns of the table. */
	const columns = $derived([
		{ key: 'number', label: m.week },
		{ key: 'phase', label: m.phase },
		{ key: 'targetMinutes', label: m.target_min },
		{ key: 'scheduledMinutes', label: m.scheduled_min },
		{ key: 'hardMinutes', label: m.hard_min },
		{ key: 'sessions', label: m.sessions }
	] as readonly { key: SortKey; label: string }[]);
</script>

<details>
	<summary>{m.season_details}</summary>
	<div class="body">
		<dl class="training-stats" aria-label={m.season_summary}>
			<div>
				<dt>{m.weeks}</dt>
				<dd>{weeks.length}</dd>
			</div>
			<div>
				<dt>{m.total}</dt>
				<dd>{hours(total)}</dd>
			</div>
			<div>
				<dt>{m.hard_sessions}</dt>
				<dd>{hard}</dd>
			</div>
			{#if most !== null}
				<div>
					<dt>{m.most_per_week}</dt>
					<dd>{hours(most)}</dd>
				</div>
			{/if}
			{#each recent as item (item.noun)}
				<div>
					<dt>{m.recent_noun(item.noun)}</dt>
					<dd>{item.minutes === null ? '--' : m.a_week(hours(item.minutes))}</dd>
				</div>
			{/each}
			<div>
				<dt>{m.confidence}</dt>
				<dd>{confidence === 'low' ? m.confidence_low : m.confidence_medium}</dd>
			</div>
		</dl>

		{#if capacity}
			<div class="scroll">
				<table aria-label={m.goal_now_plan_aria}>
					<thead>
						<tr>
							<td></td>
							<th scope="col">{m.goal}</th>
							<th scope="col">{m.last_8_weeks}</th>
							<th scope="col">{m.this_plan}</th>
						</tr>
					</thead>
					<tbody>
						{#each capacity as row (row.label)}
							<tr>
								<th scope="row">{row.label}</th>
								<td>{say(row.goal)}</td>
								<td>{say(row.now)}</td>
								<td>{say(row.plan)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		{#if notes.length}
			<ul>
				{#each notes as note (note.id)}<li>{phrase(note.explanation)}</li>{/each}
			</ul>
		{/if}

		<div class="scroll">
			<table class="weeks" aria-label={m.weeks}>
				<thead>
					<tr>
						{#each columns as column (column.key)}
							<th
								scope="col"
								aria-sort={sortKey === column.key
									? ascending
										? 'ascending'
										: 'descending'
									: 'none'}
							>
								<button type="button" onclick={() => sortBy(column.key)}>{column.label}</button>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each sorted as week (week.number)}
						<tr>
							<th scope="row">{week.number} <small>{weekRange(week)}</small></th>
							<td>{phaseTitle(week.phase)}</td>
							<td>{week.targetMinutes}</td>
							<td>{wholeMinutes(week.scheduledMinutes)}</td>
							<td>{wholeMinutes(week.hardMinutes)}</td>
							<td>{week.sessions}{week.emptyDays ? m.empty_days(week.emptyDays) : ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</details>

<style>
	summary {
		padding-block: 0.6rem;
		font-weight: 600;
		cursor: pointer;
	}
	.body {
		display: grid;
		/* Tracks may shrink below their content, so a table scrolls inside the page. */
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	dl {
		margin: 0;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.875rem;
	}
	.training-stats dd {
		font-size: 1.2rem;
	}
	ul {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding-inline-start: 1.25rem;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.4rem 0.5rem;
		border-bottom: 1px solid var(--color-border);
		text-align: end;
	}
	th[scope='row'] {
		font-weight: 600;
	}
	th:first-child,
	.weeks :is(th, td):nth-child(2) {
		text-align: start;
	}
	small {
		color: var(--color-muted);
		font-weight: 400;
	}
	button {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
	}
</style>
