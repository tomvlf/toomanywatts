<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Read-only goal assessment view (GB 3.3).
	 * Shows Required / Demonstrated / Projected capacity and gaps.
	 * Never shows a success probability or guarantee.
	 */
	import type { GoalAssessment, GoalPlannedSession } from '../application/dto';

	let {
		assessment,
		sessions = [],
		emptySlots = []
	}: {
		assessment: GoalAssessment;
		sessions?: readonly GoalPlannedSession[];
		emptySlots?: readonly { date: string; rule: { id: string; explanation: string } }[];
	} = $props();

	const fmt = (v: number | null, unit: string) => (v == null ? '--' : `${v} ${unit}`);

	const fields = [
		{ key: 'weeklyMinutes', label: 'Weekly minutes', unit: 'min' },
		{ key: 'longestSessionMinutes', label: 'Longest session', unit: 'min' },
		{ key: 'goalSpecificMinutes', label: 'Goal-specific', unit: 'min' },
		{ key: 'elevationM', label: 'Elevation', unit: 'm' },
		{ key: 'intensityMinutes', label: 'Intensity', unit: 'min' }
	] as const;

	const statusLabel: Record<GoalAssessment['status'], string> = {
		unknown: 'Unknown — not enough history yet',
		behind: 'Behind — gaps to close before the goal',
		'on-track': 'On track — demonstrated capacity meets the goal',
		'calendar-gap': 'Calendar gap — not enough selected days',
		'catalog-gap': 'Catalog gap — no honest workout variant',
		'specificity-gap': 'Specificity gap — goal-specific training not possible'
	};
</script>

<div class="assessment">
	<header>
		<h3>Goal assessment</h3>
		<span class="status" data-status={assessment.status}>{statusLabel[assessment.status]}</span>
		<span class="confidence">Confidence: {assessment.confidence}</span>
	</header>

	<table>
		<thead>
			<tr>
				<th>Capacity</th>
				<th>Required</th>
				<th>Demonstrated</th>
				<th>Projected</th>
			</tr>
		</thead>
		<tbody>
			{#each fields as field (field.key)}
				{@const gap = assessment.gaps.find((g) => g.field === field.key)}
				<tr class:gap={!!gap}>
					<td>{field.label}</td>
					<td>{fmt(assessment.required[field.key], field.unit)}</td>
					<td>{fmt(assessment.demonstrated[field.key], field.unit)}</td>
					<td>{fmt(assessment.projectedSchedule[field.key], field.unit)}</td>
				</tr>
			{/each}
		</tbody>
	</table>

	{#if assessment.gaps.length > 0}
		<section class="gaps">
			<h4>Gaps to close</h4>
			<ul>
				{#each assessment.gaps as gap (gap.field)}
					<li>
						<strong>{gap.field}</strong>: required {fmt(gap.required, '')},
						demonstrated {fmt(gap.demonstrated, '')},
						projected {fmt(gap.projected, '')}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if sessions.length > 0}
		<section class="sessions">
			<h4>Proposed sessions ({sessions.length})</h4>
			<ul>
				{#each sessions.slice(0, 14) as session (session.id)}
					<li>
						<span class="date">{session.date}</span>
						<span class="role" data-role={session.role}>{session.role}</span>
						<span>{session.minutes} min · {session.intensity}</span>
					</li>
				{/each}
				{#if sessions.length > 14}
					<li class="more">…and {sessions.length - 14} more</li>
				{/if}
			</ul>
		</section>
	{/if}

	{#if emptySlots.length > 0}
		<section class="empty">
			<h4>Empty slots ({emptySlots.length})</h4>
			<p class="hint">No fitting catalog workout for these days. The slot stays empty rather than cutting a workout.</p>
			<ul>
				{#each emptySlots.slice(0, 5) as slot (slot.date)}
					<li>{slot.date}: {slot.rule.explanation}</li>
				{/each}
			</ul>
		</section>
	{/if}

	<p class="disclaimer">
		This is a capacity comparison, not a success probability or guarantee.
		Projected values describe the prescription if completed — not predicted fitness.
	</p>
</div>

<style>
	.assessment {
		display: grid;
		gap: 1rem;
		padding: 1rem;
		border: 1px solid var(--color-rule);
		border-radius: 0.75rem;
		background: var(--color-surface);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.5rem 1rem;
	}
	h3 {
		margin: 0;
		font-size: 1.1rem;
	}
	h4 {
		margin: 0 0 0.35rem;
		font-size: 0.95rem;
	}
	.status {
		font-weight: 700;
		padding: 0.15rem 0.5rem;
		border-radius: 6px;
		font-size: 0.85rem;
	}
	.status[data-status='on-track'] {
		background: var(--color-action-soft);
		color: var(--color-action-strong);
	}
	.status[data-status='behind'],
	.status[data-status='unknown'] {
		background: var(--color-rule);
		color: var(--color-muted);
	}
	.confidence {
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th, td {
		text-align: left;
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--color-rule);
	}
	th {
		font-size: 0.8rem;
		color: var(--color-muted);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}
	tr.gap td {
		color: var(--color-action-strong);
		font-weight: 600;
	}
	ul {
		margin: 0;
		padding-left: 1.2rem;
		display: grid;
		gap: 0.25rem;
		font-size: 0.9rem;
	}
	.sessions .date {
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
		margin-right: 0.5rem;
	}
	.role {
		display: inline-block;
		padding: 0 0.4rem;
		border-radius: 4px;
		font-size: 0.8rem;
		font-weight: 700;
		margin-right: 0.5rem;
		background: var(--color-rule);
	}
	.role[data-role='long'],
	.role[data-role='intensity'],
	.role[data-role='specificity'] {
		background: var(--color-action-soft);
		color: var(--color-action-strong);
	}
	.more {
		color: var(--color-muted);
		list-style: none;
		margin-left: -1.2rem;
	}
	.hint {
		margin: 0 0 0.35rem;
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	.disclaimer {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-muted);
		border-top: 1px solid var(--color-rule);
		padding-top: 0.5rem;
	}
</style>
