<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { PlanPreviewDto, PlanPreviewWeek } from '../application/dto';
	import {
		PHASES,
		PHASE_ORDER,
		axisLabelEvery,
		hoursMinutes,
		minuteAxis,
		percentOf,
		phaseRuns,
		tierBand,
		weekRange,
		wholeMinutes
	} from './season-chart';

	/**
	 * The season the coach would generate from the form's options, drawn before anything is
	 * saved: one bar per week in its phase color, with the minutes of whole workouts that fit
	 * filled in, the week's target as a dashed outline and hard minutes hatched on top. The
	 * ceiling and the volume tier are reference lines. A range input picks the week the readout
	 * explains, so keyboard, touch and pointer reach every week at any season length.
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
	let plot = $state<HTMLDivElement>();
	const weeks = $derived(preview?.weeks ?? []);
	// The athlete's pick while it exists in this season; else the peak week, else the first.
	const selected = $derived(
		chosen !== null && chosen <= weeks.length ? chosen : (preview?.peak?.week ?? 1)
	);
	const week = $derived<PlanPreviewWeek | undefined>(weeks[selected - 1]);
	const axis = $derived(preview ? minuteAxis(preview) : { max: 1, ticks: [] });
	const band = $derived(preview ? tierBand(preview, axis.max) : null);
	const ceilingOnChart = $derived(!!preview && preview.ceilingMinutes <= axis.max);
	const tierLabel = $derived(
		preview
			? `${preview.tier.name[0].toUpperCase()}${preview.tier.name.slice(1)} tier ${preview.tier.min}–${preview.tier.max}`
			: ''
	);
	// References far above the bars are named at the top edge instead of drawn.
	const above = $derived.by(() => {
		if (!preview) return '';
		const parts = [];
		if (!ceilingOnChart) parts.push(`ceiling ${preview.ceilingMinutes}`);
		if (!band) parts.push(`${preview.tier.name} tier ${preview.tier.min}–${preview.tier.max}`);
		return parts.length ? `${parts.join(', ')} min` : '';
	});
	const runs = $derived(phaseRuns(weeks));
	const every = $derived(axisLabelEvery(weeks.length));
	// A short final week is drawn narrower: its width follows its days.
	const columns = $derived(weeks.map((item) => `minmax(0, ${item.days}fr)`).join(' '));
	const phasesShown = $derived(PHASE_ORDER.filter((phase) => weeks.some((w) => w.phase === phase)));
	/** Key weeks keep their label on every screen; the rest give way on narrow ones. */
	const isKey = (item: PlanPreviewWeek) =>
		item.number === selected || item.number === preview?.peak?.week;
	const showValue = (item: PlanPreviewWeek) => every === 1 || isKey(item);
	/** Week numbers: every nth on wide screens, every third of those on narrow ones. */
	const weekLabel = (item: PlanPreviewWeek) =>
		item.number % every === 0 || item.number === 1 || item.number === weeks.length;
	const majorWeek = (item: PlanPreviewWeek) =>
		item.number === 1 ||
		item.number === weeks.length ||
		item.number === selected ||
		item.number % (every * 3) === 0;

	const takeaway = $derived.by(() => {
		if (!preview) return '';
		const goal = goalName.trim() || 'your goal';
		const peak = preview.peak
			? `peaks at ${wholeMinutes(preview.peak.minutes)} min in week ${preview.peak.week}`
			: 'no week fits a whole workout';
		return `${weeks.length} weeks to ${goal}: ${peak}, then a ${preview.taperDays}-day taper.`;
	});

	/** Pick the week under the pointer; the range input stays the keyboard route. */
	function pick(event: MouseEvent) {
		if (!plot || !weeks.length) return;
		const rect = plot.getBoundingClientRect();
		const fraction = (event.clientX - rect.left) / rect.width;
		const total = weeks.reduce((sum, item) => sum + item.days, 0);
		let edge = 0;
		for (const item of weeks) {
			edge += item.days / total;
			if (fraction < edge) {
				chosen = item.number;
				return;
			}
		}
		chosen = weeks.length;
	}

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

		<figure class:updating>
			<figcaption class="visually-hidden">
				Weekly minutes the coach would plan, by phase. {takeaway} The table below holds every value.
			</figcaption>
			{#if above}<p class="above">↑ Off the chart: {above}</p>{/if}
			<div class="chart" aria-hidden="true">
				<div class="ticks">
					{#each axis.ticks as tick (tick)}
						<span style:bottom="{percentOf(tick, axis.max)}%">{tick}</span>
					{/each}
				</div>
				<!-- Pointer convenience only: the range input below is the accessible picker. -->
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div class="plot" bind:this={plot} onclick={pick}>
					{#each axis.ticks as tick (tick)}
						<span class="grid" style:bottom="{percentOf(tick, axis.max)}%"></span>
					{/each}
					{#if band}
						<div
							class="tier"
							style:bottom="{band.from}%"
							style:height="{Math.max(0, band.to - band.from)}%"
						>
							<span>{tierLabel}</span>
						</div>
					{/if}
					{#if ceilingOnChart}
						<div class="ceiling" style:bottom="{percentOf(preview.ceilingMinutes, axis.max)}%">
							<span>ceiling {preview.ceilingMinutes}</span>
						</div>
					{/if}
					<div class="bars" style:grid-template-columns={columns}>
						{#each weeks as item, index (item.number)}
							{@const top = Math.max(item.targetMinutes, item.scheduledMinutes)}
							<div
								class="week"
								class:selected={item.number === selected}
								style:--phase={PHASES[item.phase].color}
								style:--i={index}
							>
								<span class="target" style:height="{percentOf(item.targetMinutes, axis.max)}%"
								></span>
								<span class="fill" style:height="{percentOf(item.scheduledMinutes, axis.max)}%">
									{#if item.hardMinutes}
										<span
											class="hard"
											style:height="{(item.hardMinutes / item.scheduledMinutes) * 100}%"
										></span>
									{/if}
								</span>
								{#if showValue(item)}
									<span
										class="value"
										class:minor={!isKey(item)}
										style:bottom="{percentOf(top, axis.max)}%"
									>
										{wholeMinutes(item.scheduledMinutes)}
									</span>
								{/if}
							</div>
						{/each}
					</div>
				</div>
				<div class="weeks" style:grid-template-columns={columns}>
					{#each weeks as item (item.number)}
						<span class:selected={item.number === selected} class:minor={!majorWeek(item)}>
							{weekLabel(item) || item.number === selected ? item.number : ''}
						</span>
					{/each}
				</div>
				<div class="ribbon" style:grid-template-columns={columns}>
					{#each runs as run (run.from)}
						<span
							style:grid-column="{run.from} / {run.to + 1}"
							style:--phase={PHASES[run.phase].color}
							title={PHASES[run.phase].name}
						>
							<b>{run.to - run.from >= 2 ? PHASES[run.phase].name : PHASES[run.phase].letter}</b>
						</span>
					{/each}
					<span class="flag" title="Goal day">🏁</span>
				</div>
			</div>
		</figure>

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

		<ul class="legend" aria-label="Chart key">
			{#each phasesShown as phase (phase)}
				<li style:--phase={PHASES[phase].color}>
					<span class="swatch"></span><b>{PHASES[phase].letter}</b>
					{PHASES[phase].name}
				</li>
			{/each}
			<li><span class="swatch hatched"></span>Hard minutes</li>
			<li><span class="swatch outline"></span>Week target</li>
		</ul>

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
	/* Narrow plots keep only the key values and every third week number. */
	@container (max-width: 40rem) {
		.value.minor,
		.weeks .minor {
			visibility: hidden;
		}
	}
	figure {
		margin: 0;
		transition: opacity 200ms ease;
	}
	figure.updating {
		opacity: 0.6;
	}
	.chart {
		display: grid;
		grid-template-columns: 2.75rem minmax(0, 1fr);
		grid-template-areas: 'ticks plot' '. weeks' '. ribbon';
		row-gap: 0.25rem;
	}
	.ticks {
		grid-area: ticks;
		position: relative;
		font-size: 0.75rem;
		color: var(--color-chart-ink);
		font-variant-numeric: tabular-nums;
	}
	.ticks span {
		position: absolute;
		right: 0.4rem;
		transform: translateY(50%);
	}
	.plot {
		grid-area: plot;
		position: relative;
		height: clamp(11rem, 38vw, 16rem);
		border-bottom: 2px solid var(--color-chart-ink);
		cursor: pointer;
	}
	.grid {
		position: absolute;
		inset-inline: 0;
		border-top: 1px solid var(--color-border);
	}
	.tier {
		position: absolute;
		inset-inline: 0;
		background: var(--color-neutral-soft);
		border-top: 1px solid var(--color-border-strong);
	}
	.tier span,
	.ceiling span {
		position: absolute;
		right: 0.25rem;
		font-size: 0.75rem;
		color: var(--color-muted);
		white-space: nowrap;
	}
	.tier span {
		top: 0.15rem;
		left: 0.25rem;
		right: auto;
	}
	.above {
		justify-self: end;
		width: fit-content;
		margin: 0 0 0.5rem auto;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		border: 1px dashed var(--color-control-border);
		background: var(--color-surface);
		font-size: 0.75rem;
		color: var(--color-text);
	}
	.ceiling {
		position: absolute;
		inset-inline: 0;
		border-top: 2px dashed var(--color-text);
		z-index: 2;
	}
	.ceiling span {
		bottom: 0.15rem;
		background: var(--color-surface);
		padding-inline: 0.2rem;
		color: var(--color-text);
	}
	.bars {
		position: absolute;
		inset: 0;
		display: grid;
		column-gap: clamp(1px, 0.6vw, 6px);
		z-index: 1;
	}
	.week {
		position: relative;
		height: 100%;
		border-radius: 0.25rem 0.25rem 0 0;
	}
	.week.selected {
		background: linear-gradient(to top, var(--color-action-soft), transparent 85%);
	}
	.week.selected .fill {
		box-shadow: 0 0 0 2px var(--color-text);
	}
	.target,
	.fill {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		border-radius: 0.3rem 0.3rem 0 0;
		transition: height 420ms cubic-bezier(0.2, 0.8, 0.2, 1);
		transition-delay: calc(var(--i) * 14ms);
	}
	.target {
		border: 2px dashed var(--phase);
		border-bottom: 0;
	}
	.fill {
		inset-inline: 2px;
		background: var(--phase);
		overflow: hidden;
	}
	.hard {
		position: absolute;
		inset-inline: 0;
		top: 0;
		background: repeating-linear-gradient(-45deg, var(--color-surface) 0 3px, transparent 3px 7px);
		border-bottom: 2px solid var(--color-surface);
	}
	.value {
		position: absolute;
		left: 50%;
		transform: translate(-50%, -0.2rem);
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text);
		white-space: nowrap;
		transition: bottom 420ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.week.selected .value {
		font-weight: 700;
	}
	.weeks {
		grid-area: weeks;
		display: grid;
		column-gap: clamp(1px, 0.6vw, 6px);
		font-size: 0.75rem;
		color: var(--color-chart-ink);
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.weeks .selected {
		color: var(--color-text);
		font-weight: 700;
	}
	.ribbon {
		grid-area: ribbon;
		position: relative;
		display: grid;
		column-gap: 2px;
	}
	.ribbon > span:not(.flag) {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
		font-size: 0.75rem;
		text-align: center;
		overflow: hidden;
		white-space: nowrap;
	}
	.ribbon > span:not(.flag)::before {
		content: '';
		height: 0.5rem;
		border-radius: 999px;
		background: var(--phase);
	}
	.flag {
		position: absolute;
		right: -0.6rem;
		top: -0.45rem;
		font-size: 1rem;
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
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.875rem;
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.swatch {
		width: 0.9rem;
		height: 0.9rem;
		border-radius: 0.2rem;
		background: var(--phase);
	}
	.swatch.hatched {
		background:
			repeating-linear-gradient(-45deg, var(--color-surface) 0 2px, transparent 2px 5px),
			var(--color-chart-ink);
	}
	.swatch.outline {
		background: none;
		border: 2px dashed var(--color-chart-ink);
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
	@media (prefers-reduced-motion: reduce) {
		figure,
		.target,
		.fill,
		.value {
			transition: none;
		}
	}
</style>
