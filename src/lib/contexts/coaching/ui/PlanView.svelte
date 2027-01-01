<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, formatNumber, hours } from '$lib/shared-kernel/format';
	import { unitWords } from '$lib/shared-kernel/locale';
	import { resolve } from '$app/paths';
	import { sportLabel, type AuditEntry, type PlanDto } from '../application/dto';
	import { phaseName } from './season-chart';
	import { messages } from './messages';

	/** Shows the whole plan, week by week, with the coach's last decisions. */
	let {
		plan,
		audit,
		titles = null
	}: {
		/** The plan. */
		plan: PlanDto;
		/** The record of what the coach decided. */
		audit: readonly AuditEntry[];
		/** Workout titles by ID; null while they are read. */
		titles?: ReadonlyMap<string, string> | null;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	// The history arrives oldest first. Reverse only the visible tail, never the source.
	let recentAudit = $derived([...audit].slice(-20).reverse());
	// The change that produced the revision on screen, when it was a recalculation.
	let replanned = $derived(
		[...audit]
			.reverse()
			.find(
				(entry): entry is Extract<AuditEntry, { kind: 'plan-adapted' }> =>
					entry.kind === 'plan-adapted' &&
					entry.toRevision === plan.revision &&
					entry.fromRevision !== entry.toRevision
			)
	);
	/** How many sessions changed, in words. */
	const changeSummary = (count: number) => m.changes_after_today(count);
	/** Whether a decision planned the coming weeks again. */
	const isReplan = (entry: AuditEntry) =>
		entry.kind === 'plan-adapted' &&
		entry.appliedRules.some((rule) => rule.id === 'plan-replanned');
	/** A number with its unit; "--" when it is unknown. */
	const measure = (value: number | null, unit = '') =>
		value === null ? '--' : `${formatNumber(value, 2)}${unit}`;

	/** Label each audit kind for the history list without rewriting its saved explanation. */
	function auditLabel(entry: AuditEntry): string {
		switch (entry.kind) {
			case 'plan-generated':
				return m.audit_plan_created;
			case 'coach-decision-made':
				return m.audit_today_decision;
			case 'session-reviewed':
				return m.audit_session_reviewed;
			case 'goal-warnings':
				return m.audit_goal_warnings;
			case 'plan-adapted':
				// An AI revision names its model; the deterministic labels stay for coach writes.
				if (entry.source?.kind === 'ai') return m.audit_ai_revised(entry.source.model);
				// A history reread changes the saved evidence, never a session or target.
				if (entry.appliedRules.some((rule) => rule.id === 'evidence-refreshed'))
					return m.audit_history_updated;
				if (isReplan(entry)) return m.audit_recalculated;
				return entry.fromRevision === entry.toRevision ? m.audit_reviewed : m.audit_adapted;
			case 'plan-imported':
				return m.audit_imported;
		}
	}

	/** The word of a session's status, in the active locale. */
	function statusWord(status: string): string {
		return status === 'completed'
			? m.status_completed
			: status === 'missed'
				? m.status_missed
				: status === 'withheld'
					? m.status_withheld
					: m.status_planned;
	}

	/** The word of a session's intensity, in the active locale. */
	const intensityWord = (intensity: string) =>
		intensity === 'hard' ? m.kind_hard_low : m.kind_easy_low;
</script>

<section class="plan" aria-labelledby="plan-heading">
	<div class="plan-heading">
		<div>
			<h2 id="plan-heading">{plan.goal.name}</h2>
		</div>
		<p class="goal-date">
			<time datetime={plan.goal.date}>{formatDate(plan.goal.date)}</time>
		</p>
	</div>

	{#if replanned && isReplan(replanned)}
		<p class="replanned" role="status">
			{m.replanned}
			<time datetime={new Date(replanned.at).toISOString()}>
				{formatDate(replanned.at)}
			</time>
			· <a href="#audit-heading">{changeSummary(replanned.changes?.length ?? 0)}</a>
		</p>
	{/if}

	{#each plan.weeks as week (week.id)}
		<section
			class="week"
			aria-label={m.week_aria(formatDate(week.startDate), formatDate(week.endDate))}
		>
			<header class="week-heading">
				<h3>{formatDate(week.startDate, 'day')} – {formatDate(week.endDate)}</h3>
				<p>{phaseName(week.phase)}</p>
				<p>{m.of_hours(hours(week.scheduledMinutes), hours(week.targetMinutes))}</p>
				{#if week.sportLoads?.length}
					<div>
						{#each week.sportLoads as load (load.sport)}
							<p>
								{sportLabel(load.sport)} · {m.load_method(load.loadMethod)}
								{load.scheduledTss ?? '--'}/{load.targetTss ?? '--'}
							</p>
						{/each}
					</div>
				{:else}
					<p>TSS {week.scheduledTss ?? '--'}/{week.targetTss ?? '--'}</p>
				{/if}
			</header>
			{#if week.sessions.length}
				<ul class="sessions">
					{#each week.sessions as session (session.id)}
						<li data-intensity={session.intensity} data-status={session.status}>
							<time datetime={session.date}>{formatDate(session.date, 'weekdayDay')}</time>
							<span class="session-label">
								<strong>
									{sportLabel(session.sport)} · {intensityWord(session.intensity)} · {statusWord(
										session.status
									)}
								</strong>
								<small>
									<a href={resolve('/workout/[id]', { id: session.workoutId })}>
										{titles?.get(session.workoutId) ?? m.workout}
									</a>
								</small>
							</span>
							<span class="minutes">{hours(session.minutes)}</span>
							<span class="load">
								{m.load_method(session.loadMethod)}
								{session.estimatedTss ?? '--'}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="no-sessions">--</p>
			{/if}
		</section>
	{:else}
		<p class="no-sessions">--</p>
	{/each}
</section>

<section class="audit" aria-labelledby="audit-heading">
	<h2 id="audit-heading">{m.history}</h2>
	{#if audit.length}
		<ol>
			{#each recentAudit as entry (entry.id)}
				<li>
					<div class="audit-heading">
						<strong>{auditLabel(entry)}</strong>
						<time datetime={new Date(entry.at).toISOString()}>
							{formatDate(entry.at)}
						</time>
					</div>
					{#if entry.kind === 'session-reviewed'}
						<table class="comparison">
							<caption>{m.planned_vs_recorded}</caption>
							<thead>
								<tr>
									<th scope="col">{m.measure}</th>
									<th scope="col">{m.planned}</th>
									<th scope="col">{m.recorded}</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<th scope="row">{m.duration}</th>
									<td>{measure(entry.plannedMinutes, ` ${unitWords().minute}`)}</td>
									<td>{measure(entry.actualMinutes, ` ${unitWords().minute}`)}</td>
								</tr>
								<tr>
									<th scope="row">{m.training_stress}</th>
									<td>{measure(entry.plannedTss, ` ${m.load_method(entry.plannedLoadMethod)}`)}</td>
									<td>{measure(entry.actualTss, ` ${m.load_method(entry.loadMethod)}`)}</td>
								</tr>
							</tbody>
						</table>
					{/if}
					{#if entry.kind === 'plan-adapted' && entry.changes?.length}
						<ul class="changes" aria-label={m.changes}>
							{#each entry.changes as change, index (index)}
								<li>{change}</li>
							{/each}
						</ul>
					{/if}
					<p>{entry.explanation}</p>
				</li>
			{/each}
		</ol>
	{:else}
		<p>--</p>
	{/if}
</section>

<style>
	.plan,
	.audit {
		margin-top: 2.5rem;
	}
	.plan-heading,
	.week-heading,
	.audit-heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
	.replanned {
		margin: 1rem 0 0;
		padding: 0.75rem 1rem;
		border-inline-start: 4px solid var(--action);
		background: var(--color-surface-sunken);
	}
	.replanned a {
		display: inline-block;
		min-height: 1.5rem;
	}
	.changes {
		margin: 0.5rem 0;
		padding-inline-start: 1.25rem;
	}
	.audit .changes li {
		padding: 0.15rem 0;
		border-top: 0;
	}
	.plan-heading h2,
	.audit h2 {
		font-size: clamp(1.45rem, 4vw, 2rem);
	}
	.goal-date,
	.week-heading p,
	.audit time,
	.minutes,
	.load {
		font-variant-numeric: tabular-nums;
	}
	.goal-date {
		margin: 0;
		text-align: end;
	}
	.week {
		margin-top: 1.25rem;
		border-top: 1px solid var(--color-rule);
	}
	.week-heading {
		padding: 0.75rem 0;
	}
	.week-heading h3,
	.week-heading p {
		margin: 0;
	}
	.week-heading > p:first-of-type {
		text-transform: capitalize;
	}
	.week-heading p {
		color: var(--color-muted);
		text-align: end;
	}
	.sessions,
	.audit ol {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.sessions li {
		display: grid;
		grid-template-columns: minmax(5.5rem, 0.7fr) minmax(0, 2fr) auto auto;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 0.5rem;
		border-top: 1px solid var(--color-border);
		border-inline-start: 4px solid var(--color-ok);
		font-variant-numeric: tabular-nums;
	}
	.sessions li[data-intensity='hard'] {
		border-inline-start-color: var(--action);
	}
	.sessions li[data-status='missed'],
	.sessions li[data-status='withheld'] {
		background: var(--color-bg);
	}
	.session-label {
		overflow-wrap: anywhere;
	}
	.session-label small {
		display: block;
		color: var(--color-muted);
		overflow-wrap: anywhere;
	}
	.minutes,
	.load {
		white-space: nowrap;
	}
	.no-sessions {
		padding: 0.75rem 0;
		border-top: 1px solid var(--color-border);
	}
	.audit {
		padding-top: 1.25rem;
		border-top: 1px solid var(--color-rule);
	}
	.audit ol {
		margin-top: 1rem;
	}
	.audit li {
		padding: 0.8rem 0;
		border-top: 1px solid var(--color-border);
	}
	.audit-heading {
		color: var(--action);
	}
	.audit time {
		color: var(--color-muted);
		white-space: nowrap;
	}
	.audit li p {
		margin: 0.35rem 0 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.comparison {
		margin-top: 0.75rem;
		width: 100%;
		max-width: 32rem;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	.comparison caption,
	.comparison th {
		text-align: start;
	}
	.comparison caption {
		font-weight: 650;
	}
	.comparison th,
	.comparison td {
		padding: 0.25rem 0.5rem 0.25rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	@media (max-width: 520px) {
		.plan-heading,
		.week-heading {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.25rem;
		}
		.goal-date,
		.week-heading p {
			text-align: start;
		}
		.sessions li {
			grid-template-columns: 1fr auto;
		}
		.session-label {
			grid-column: 1;
		}
		.minutes,
		.load {
			grid-column: 2;
			text-align: end;
		}
	}
</style>
