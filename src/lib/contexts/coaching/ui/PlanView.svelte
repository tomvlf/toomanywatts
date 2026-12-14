<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { loadLabel, sportLabel, type AuditEntry, type PlanDto } from '../application/dto';

	let { plan, audit }: { plan: PlanDto; audit: readonly AuditEntry[] } = $props();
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
	const changeSummary = (count: number) =>
		`${count} ${count === 1 ? 'change' : 'changes'} after today`;
	const isReplan = (entry: AuditEntry) =>
		entry.kind === 'plan-adapted' &&
		entry.appliedRules.some((rule) => rule.id === 'plan-replanned');
	const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
	const measure = (value: number | null, unit = '') =>
		value === null ? '--' : `${format.format(value)}${unit}`;

	/** Label each audit kind for the history list without rewriting its saved explanation. */
	function auditLabel(entry: AuditEntry): string {
		switch (entry.kind) {
			case 'plan-generated':
				return 'Plan created';
			case 'coach-decision-made':
				return "Today's decision";
			case 'session-reviewed':
				return 'Session reviewed';
			case 'plan-adapted':
				// A history reread changes the saved evidence, never a session or target.
				if (entry.appliedRules.some((rule) => rule.id === 'evidence-refreshed'))
					return 'Training history updated';
				if (isReplan(entry)) return 'Plan recalculated';
				return entry.fromRevision === entry.toRevision ? 'Plan reviewed' : 'Plan adapted';
		}
	}
</script>

<section class="plan" aria-labelledby="plan-heading">
	<div class="plan-heading">
		<div>
			<p class="eyebrow">Training plan</p>
			<h2 id="plan-heading">{plan.goal.name}</h2>
		</div>
		<p class="goal-date">
			Goal date <time datetime={plan.goal.date}>{plan.goal.date}</time>
		</p>
	</div>

	{#if replanned && isReplan(replanned)}
		<p class="replanned" role="status">
			Plan recalculated on <time datetime={new Date(replanned.at).toISOString()}>
				{new Date(replanned.at).toISOString().slice(0, 10)}
			</time>
			from your recent training: {changeSummary(replanned.changes?.length ?? 0)}.
			<a href="#audit-heading">See what changed and why</a>
		</p>
	{/if}

	{#each plan.weeks as week (week.id)}
		<section class="week" aria-label="Week {week.startDate} to {week.endDate}">
			<header class="week-heading">
				<h3>{week.startDate} - {week.endDate}</h3>
				<p>{week.phase}</p>
				<p>{week.scheduledMinutes} of {week.targetMinutes} minutes</p>
				{#if week.sportLoads?.length}
					<div>
						{#each week.sportLoads as load (load.sport)}
							<p>
								{sportLabel(load.sport)} · {loadLabel(load.loadMethod)}
								{load.scheduledTss ?? '--'} of {load.targetTss ?? '--'}
							</p>
						{/each}
					</div>
				{:else}
					<p>Training stress {week.scheduledTss ?? '--'} of {week.targetTss ?? '--'}</p>
				{/if}
			</header>
			{#if week.sessions.length}
				<ul class="sessions">
					{#each week.sessions as session (session.id)}
						<li data-intensity={session.intensity} data-status={session.status}>
							<time datetime={session.date}>{session.date}</time>
							<span class="session-label">
								<strong>
									{sportLabel(session.sport)} · {session.intensity} session, {session.status}
								</strong>
								<small>
									<a href={resolve('/workout/[id]', { id: session.workoutId })}>
										Workout {session.workoutId.replace(/^library:/, '')}
									</a>
								</small>
							</span>
							<span class="minutes">{session.minutes} min</span>
							<span class="load">
								{loadLabel(session.loadMethod)}
								{session.estimatedTss ?? '--'}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="no-sessions">No sessions are scheduled for this week.</p>
			{/if}
		</section>
	{:else}
		<p class="no-sessions">This plan has no scheduled weeks.</p>
	{/each}
</section>

<section class="audit" aria-labelledby="audit-heading">
	<h2 id="audit-heading">Decision and plan history</h2>
	<p>Each entry records the rules and evidence behind a coaching decision.</p>
	{#if audit.length}
		{#if audit.length > recentAudit.length}
			<p>Showing the {recentAudit.length} most recent entries.</p>
		{/if}
		<ol>
			{#each recentAudit as entry (entry.id)}
				<li>
					<div class="audit-heading">
						<strong>{auditLabel(entry)}</strong>
						<time datetime={new Date(entry.at).toISOString()}>
							{new Date(entry.at).toISOString().slice(0, 10)}
						</time>
					</div>
					{#if entry.kind === 'session-reviewed'}
						<table class="comparison">
							<caption>Planned vs. recorded</caption>
							<thead>
								<tr>
									<th scope="col">Measure</th>
									<th scope="col">Planned</th>
									<th scope="col">Recorded</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<th scope="row">Duration</th>
									<td>{measure(entry.plannedMinutes, ' min')}</td>
									<td>{measure(entry.actualMinutes, ' min')}</td>
								</tr>
								<tr>
									<th scope="row">Training stress</th>
									<td>{measure(entry.plannedTss, ` ${loadLabel(entry.plannedLoadMethod)}`)}</td>
									<td>{measure(entry.actualTss, ` ${loadLabel(entry.loadMethod)}`)}</td>
								</tr>
							</tbody>
						</table>
					{/if}
					{#if entry.kind === 'plan-adapted' && entry.changes?.length}
						<ul class="changes" aria-label="Changes">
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
		<p>No decision history is available for this plan yet.</p>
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
	.eyebrow {
		margin: 0 0 0.25rem;
		color: var(--color-muted);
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
