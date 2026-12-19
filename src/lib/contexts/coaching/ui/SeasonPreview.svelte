<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { PlanPreviewDto, PlanPreviewWeek } from '../application/dto';
	import { climbWeeks } from '../application/queries/season-climb';
	import SeasonClimb from './SeasonClimb.svelte';
	import { PHASES, hoursMinutes, weekRange, wholeMinutes } from './season-chart';

	/**
	 * The season the coach would generate from the form's options, drawn before anything is
	 * saved as the same climb the coach page shows: whole-workout minutes per week, graded by
	 * ramp. A range input picks the week the readout explains (target, hard minutes, empty
	 * days) and moves the climb's marker, so keyboard, touch and pointer reach every week.
	 */
	let {
		preview,
		updating = false,
		error = '',
		goalName = ''
	}: {
		preview: PlanPreviewDto | null;
		updating?: boolean;
		error?: string;
		goalName?: string;
	} = $props();

	let chosen = $state<number | null>(null);
	const weeks = $derived(preview?.weeks ?? []);
	// The athlete's pick while it exists in this season; else the peak week, else the first.
	const selected = $derived(
		chosen !== null && chosen <= weeks.length ? chosen : (preview?.peak?.week ?? 1)
	);
	const week = $derived<PlanPreviewWeek | undefined>(weeks[selected - 1]);
	const climb = $derived(
		climbWeeks(
			weeks.map((item) => ({
				number: item.number,
				startDate: item.startDate,
				endDate: item.endDate,
				phase: item.phase,
				minutes: item.scheduledMinutes
			}))
		)
	);

	const takeaway = $derived.by(() => {
		if (!preview) return '';
		const goal = goalName.trim() || 'your goal';
		const peak = preview.peak
			? `peaks at ${wholeMinutes(preview.peak.minutes)} min in week ${preview.peak.week}`
			: 'no week fits a whole workout';
		return `${weeks.length} weeks to ${goal}: ${peak}, then a ${preview.taperDays}-day taper.`;
	});

	type SortKey =
		'number' | 'phase' | 'targetMinutes' | 'scheduledMinutes' | 'hardMinutes' | 'sessions';
	let sortKey = $state<SortKey>('number');
	let ascending = $state(true);
	const sorted = $derived(
		[...weeks].sort((a, b) => {
			const left = sortKey === 'phase' ? PHASES[a.phase].name : a[sortKey];
			const right = sortKey === 'phase' ? PHASES[b.phase].name : b[sortKey];
			const order = left < right ? -1 : left > right ? 1 : a.number - b.number;
			return ascending ? order : -order;
		})
	);
	function sortBy(key: SortKey) {
		ascending = sortKey === key ? !ascending : key === 'number' || key === 'phase';
		sortKey = key;
	}
	const columnsTable: readonly { key: SortKey; label: string }[] = [
		{ key: 'number', label: 'Week' },
		{ key: 'phase', label: 'Phase' },
		{ key: 'targetMinutes', label: 'Target (min)' },
		{ key: 'scheduledMinutes', label: 'Scheduled (min)' },
		{ key: 'hardMinutes', label: 'Hard (min)' },
		{ key: 'sessions', label: 'Sessions' }
	];
</script>

<section class="season" aria-labelledby="season-heading" aria-busy={updating}>
	<h3 id="season-heading">Your season at a glance</h3>
	{#if !preview}
		{#if error}
			<p class="note" role="status">Preview unavailable: {error}</p>
		{:else if updating}
			<p class="note" role="status">Drawing your season...</p>
		{:else}
			<p class="note">
				Enter the start and goal dates, at least one training day and a weekly limit to see the
				season the coach would plan.
			</p>
		{/if}
	{:else}
		<p class="takeaway">{takeaway}</p>
		<dl class="training-stats" aria-label="Season summary">
			<div>
				<dt>Weeks</dt>
				<dd>{weeks.length}</dd>
			</div>
			<div>
				<dt>Peak week</dt>
				<dd>{preview.peak ? `${wholeMinutes(preview.peak.minutes)} min` : '--'}</dd>
			</div>
			<div>
				<dt>Weekly ceiling</dt>
				<dd>{preview.ceilingMinutes} min</dd>
			</div>
			<div>
				<dt>Total</dt>
				<dd>{hoursMinutes(preview.totalMinutes)} h</dd>
			</div>
			<div>
				<dt>Hard sessions</dt>
				<dd>{preview.hardSessions}</dd>
			</div>
			<div>
				<dt>Confidence</dt>
				<dd>{preview.confidence}</dd>
			</div>
		</dl>

		<div class="climb" class:updating>
			<SeasonClimb
				weeks={climb}
				current={selected - 1}
				marker={`Wk ${selected}`}
				goalLabel={goalName.trim() || 'your goal'}
				table={false}
			/>
		</div>

		<label class="picker">
			<span>Week <b>{selected}</b> of {weeks.length}</span>
			<input
				type="range"
				min="1"
				max={weeks.length}
				value={selected}
				oninput={(event) => (chosen = Number(event.currentTarget.value))}
				aria-valuetext={week ? `Week ${week.number}, ${PHASES[week.phase].name}` : undefined}
			/>
		</label>

		{#if week}
			<div class="readout" aria-live="polite" style:--phase={PHASES[week.phase].color}>
				<p class="readout-title">
					<span class="chip">{PHASES[week.phase].letter}</span>
					Week {week.number} · {weekRange(week)} · {PHASES[week.phase].name}
				</p>
				<p>
					Target {week.targetMinutes} min · scheduled {wholeMinutes(week.scheduledMinutes)} min in {week.sessions}
					{week.sessions === 1 ? 'session' : 'sessions'}{#if week.hardSessions}, {week.hardSessions}
						hard ({wholeMinutes(week.hardMinutes)} min){/if}.
				</p>
				{#if week.scheduledMinutes < week.targetMinutes}
					<p>
						{wholeMinutes(week.targetMinutes - week.scheduledMinutes)} min of the target stay open: only
						whole workouts are scheduled, and a week grows at most {preview.rampPercent}% above the
						weeks before it.
					</p>
				{/if}
				{#if week.emptyDays}
					<p>
						{week.emptyDays} available {week.emptyDays === 1 ? 'day stays' : 'days stay'} empty: no whole
						workout fits there.
					</p>
				{/if}
				<p class="why">{PHASES[week.phase].why}</p>
			</div>
		{/if}

		{#if preview.notes.length}
			<ul class="notes">
				{#each preview.notes as note (note.id)}<li>{note.explanation}</li>{/each}
			</ul>
		{/if}
		{#if error}<p class="note" role="status">Preview not updated: {error}</p>{/if}
		{#if updating}<p class="visually-hidden" role="status">Updating the preview...</p>{/if}

		<details>
			<summary>Show the weeks as a table</summary>
			<div class="table-scroll">
				<table>
					<thead>
						<tr>
							{#each columnsTable as column (column.key)}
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
						{#each sorted as item (item.number)}
							<tr>
								<th scope="row">{item.number} <small>{weekRange(item)}</small></th>
								<td>{PHASES[item.phase].name}</td>
								<td>{item.targetMinutes}</td>
								<td>{wholeMinutes(item.scheduledMinutes)}</td>
								<td>{wholeMinutes(item.hardMinutes)}</td>
								<td>{item.sessions}{item.emptyDays ? ` (${item.emptyDays} empty)` : ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</details>
	{/if}
	<p class="source">
		Drawn by the coach's deterministic rules on this device from your options and saved history.
		Nothing is saved until you create the plan. Not medical advice.
	</p>
</section>

<style>
	.season {
		container-type: inline-size;
		display: grid;
		/* Tracks may shrink below their content, so the table scrolls inside the card. */
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
		margin: 1rem 0;
		padding: 1rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		box-shadow: 0 1px 3px var(--color-shadow-soft);
	}
	h3 {
		margin: 0;
	}
	p {
		margin: 0;
	}
	.takeaway {
		font-weight: 600;
	}
	.note,
	.source {
		color: var(--color-muted);
	}
	.source {
		font-size: 0.875rem;
	}
	dl {
		margin: 0;
	}
	.season .training-stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
		gap: 0.75rem 1rem;
	}
	.season .training-stats dt {
		font-size: 0.8rem;
		color: var(--color-muted);
	}
	.season .training-stats dd {
		font-size: clamp(1.1rem, 3.2vw, 1.6rem);
	}
	/* Shown while the planner recomputes, so a stale shape is never mistaken for the new one. */
	.climb.updating {
		opacity: 0.55;
	}
	.picker {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	.picker input {
		width: 100%;
		min-height: 2rem;
		accent-color: var(--action);
	}
	.readout {
		display: grid;
		gap: 0.3rem;
		padding: 0.75rem;
		border-inline-start: 0.35rem solid var(--phase);
		border-radius: 0.5rem;
		background: var(--color-surface-sunken);
	}
	.readout-title {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 700;
	}
	.chip {
		display: inline-grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 0.35rem;
		border: 2px solid var(--phase);
		font-size: 0.8rem;
	}
	.why {
		color: var(--color-muted);
	}
	.notes {
		margin: 0;
		padding-inline-start: 1.25rem;
		display: grid;
		gap: 0.25rem;
	}
	.table-scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--color-border);
		text-align: end;
	}
	th[scope='row'],
	td:nth-child(2),
	thead th:nth-child(-n + 2) {
		text-align: start;
	}
	th small {
		color: var(--color-muted);
		font-weight: 400;
	}
	thead button {
		min-height: 2rem;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-weight: 700;
		color: inherit;
		cursor: pointer;
	}
	summary {
		min-height: 2rem;
		cursor: pointer;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
