<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ClimbWeek } from '../application/queries/season-climb';

	/**
	 * The season as a climb profile: height is each week's scheduled minutes, colour the climb
	 * grade of its ramp against the last full-load week, hatching marks easier weeks. The run-in
	 * after the last week ends at the goal flag. Every value is also in the sortable table.
	 */
	let {
		weeks,
		current = null,
		goalLabel,
		tableLabel = 'Table',
		marker = 'You',
		table = true
	}: {
		weeks: readonly ClimbWeek[];
		/** Index of the week holding today, marked "You"; null for none. */
		current?: number | null;
		/** Goal name and date, read with the flag. */
		goalLabel: string;
		tableLabel?: string;
		/** Text on the marker over `current`, such as "You" or "Wk 3". */
		marker?: string;
		/** Whether to add the sortable table; off where the caller shows its own. */
		table?: boolean;
	} = $props();

	const uid = $props.id();
	const markerWidth = $derived(Math.max(32, marker.length * 7.5 + 10));
	let width = $state(360);
	const H = 170;
	const TOP = 40;
	const BASE = H - 26;
	const RUN_IN = 26;

	const hm = (minutes: number) =>
		minutes < 60
			? `${minutes} min`
			: `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
	const ramp = (week: ClimbWeek) =>
		week.rampPercent === null
			? '--'
			: `${week.rampPercent > 0 ? '+' : week.rampPercent < 0 ? '−' : ''}${Math.abs(week.rampPercent)}%`;
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	const phaseName = (phase: string) => phase[0]!.toUpperCase() + phase.slice(1);

	const geometry = $derived.by(() => {
		const n = weeks.length;
		const top = Math.max(60, ...weeks.map((week) => week.minutes));
		const span = Math.max(1, width - 12 - RUN_IN);
		const x = (i: number) => 6 + (i / Math.max(1, n)) * span;
		const y = (minutes: number) => BASE - (minutes / top) * (BASE - TOP);
		const first = weeks[0]?.minutes ?? 0;
		const stretches = weeks.map((week, i) => {
			const from = i === 0 ? first * 0.85 : weeks[i - 1]!.minutes;
			const [x0, x1, y0, y1] = [x(i), x(i + 1), y(from), y(week.minutes)];
			return {
				week,
				d: `M${x0} ${y0}L${x1} ${y1}L${x1} ${BASE}L${x0} ${BASE}Z`,
				mid: (x0 + x1) / 2,
				crest: Math.min(y0, y1),
				wide: x1 - x0 >= 26
			};
		});
		const last = weeks[n - 1];
		const end = x(n);
		const runIn = last ? `M${end} ${y(last.minutes)}L${width - 8} ${BASE}L${end} ${BASE}Z` : '';
		// One label where each base, build, peak or taper run starts, skipped when crowded.
		const phases: { x: number; label: string }[] = [];
		weeks.forEach((week, i) => {
			if (week.phase === 'recovery' || weeks[i - 1]?.phase === week.phase) return;
			const at = x(i) + 2;
			const prior = phases.at(-1);
			if (prior?.label === phaseName(week.phase)) return;
			// Room for the previous label's text: 9 px a character at 0.8rem, plus a 12 px gap.
			if (!prior || at - prior.x > prior.label.length * 9 + 12)
				phases.push({ x: at, label: phaseName(week.phase) });
		});
		const you =
			current !== null && weeks[current]
				? {
						x: (x(current) + x(current + 1)) / 2,
						y:
							(y(current === 0 ? first * 0.85 : weeks[current - 1]!.minutes) +
								y(weeks[current]!.minutes)) /
							2
					}
				: null;
		return { stretches, runIn, phases, you, flagX: width - 10 };
	});

	const peak = $derived(
		weeks.reduce<ClimbWeek | null>(
			(best, week) => (!best || week.minutes > best.minutes ? week : best),
			null
		)
	);
	const summary = $derived(
		weeks.length
			? `${plural(weeks.length, 'week')}, highest ${hm(peak!.minutes)} in week ${peak!.number}, ${plural(weeks.filter((week) => week.easier).length, 'easier week')}, ending at ${goalLabel}.${current === null ? '' : marker === 'You' ? ` You are in week ${current + 1}.` : ` Week ${current + 1} is marked.`}`
			: 'No weeks to draw.'
	);

	type Column = 'number' | 'minutes' | 'rampPercent';
	let sort = $state<{ column: Column; descending: boolean }>({
		column: 'number',
		descending: false
	});
	const rows = $derived(
		[...weeks].sort((a, b) => {
			const av = a[sort.column] ?? -Infinity;
			const bv = b[sort.column] ?? -Infinity;
			return (av < bv ? -1 : av > bv ? 1 : 0) * (sort.descending ? -1 : 1);
		})
	);
	const by = (column: Column) =>
		(sort = {
			column,
			descending: sort.column === column ? !sort.descending : column !== 'number'
		});
	const ariaSort = (column: Column) =>
		sort.column === column ? (sort.descending ? 'descending' : 'ascending') : 'none';
	const KEY = [
		{ grade: 2, label: 'steady' },
		{ grade: 3, label: '≤2.5%' },
		{ grade: 4, label: '≤5%' },
		{ grade: 5, label: '≤10%' },
		{ grade: 6, label: '>10%' }
	] as const;
	const GRADE_WORDS = ['', '--', 'steady', 'up to 2.5%', '2.5 to 5%', '5 to 10%', '10% or more'];
</script>

<figure class="climb" bind:clientWidth={width}>
	<svg viewBox={`0 0 ${width} ${H}`} {width} height={H} role="img" aria-label={summary}>
		<defs>
			<pattern
				id={`${uid}-easy`}
				width="6"
				height="6"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<rect width="6" height="6" class="easy-ground" />
				<line x1="0" y1="0" x2="0" y2="6" class="easy-line" />
			</pattern>
		</defs>
		<line x1="0" x2={width} y1={BASE} y2={BASE} class="road" />
		{#each geometry.stretches as stretch (stretch.week.number)}
			<path
				d={stretch.d}
				class="stretch {stretch.week.easier ? 'easy' : `g${stretch.week.grade}`}"
				fill={stretch.week.easier ? `url(#${uid}-easy)` : undefined}
			/>
			{#if !stretch.week.easier && stretch.week.grade >= 5 && stretch.wide}
				<text x={stretch.mid} y={stretch.crest - 5} class="pct">{ramp(stretch.week)}</text>
			{/if}
		{/each}
		{#if geometry.runIn}<path
				d={geometry.runIn}
				class="stretch easy"
				fill={`url(#${uid}-easy)`}
			/>{/if}
		<g transform={`translate(${geometry.flagX - 12} ${BASE - 28})`} class="flag">
			<line x1="2" y1="0" x2="2" y2="28" />
			<rect x="3" y="0" width="12" height="9" class="flag-cloth" />
			<rect x="3" y="0" width="4" height="3" /><rect x="11" y="0" width="4" height="3" />
			<rect x="7" y="3" width="4" height="3" /><rect x="3" y="6" width="4" height="3" /><rect
				x="11"
				y="6"
				width="4"
				height="3"
			/>
		</g>
		{#each geometry.phases as phase (phase.x)}
			<text x={phase.x} y={H - 8} class="phase">{phase.label}</text>
		{/each}
		{#if geometry.you}
			<g class="you">
				<line
					x1={geometry.you.x}
					x2={geometry.you.x}
					y1={geometry.you.y}
					y2={geometry.you.y - 26}
				/>
				<rect
					x={geometry.you.x - markerWidth / 2}
					y={geometry.you.y - 44}
					width={markerWidth}
					height="18"
					rx="3"
				/>
				<text x={geometry.you.x} y={geometry.you.y - 31}>{marker}</text>
				<circle cx={geometry.you.x} cy={geometry.you.y} r="4.5" />
			</g>
		{/if}
	</svg>
	<figcaption>
		<ul class="key" aria-label="Colour is the weekly ramp">
			{#each KEY as item (item.grade)}
				<li><i class="g{item.grade}"></i>{item.label}</li>
			{/each}
			<li><i class="easy-swatch"></i>easier</li>
		</ul>
	</figcaption>
</figure>
{#if table}
	<details>
		<summary>{tableLabel}</summary>
		<table>
			<caption class="visually-hidden">{summary}</caption>
			<thead>
				<tr>
					<th scope="col" aria-sort={ariaSort('number')}>
						<button type="button" onclick={() => by('number')}>Week</button>
					</th>
					<th scope="col">Starts</th>
					<th scope="col">Phase</th>
					<th scope="col" aria-sort={ariaSort('minutes')}>
						<button type="button" onclick={() => by('minutes')}>Scheduled</button>
					</th>
					<th scope="col" aria-sort={ariaSort('rampPercent')}>
						<button type="button" onclick={() => by('rampPercent')}>Ramp</button>
					</th>
					<th scope="col">Grade</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as week (week.number)}
					<tr aria-current={current !== null && week.number === current + 1 ? 'date' : undefined}>
						<td>{week.number}</td>
						<td>{week.startDate}</td>
						<td>{phaseName(week.phase)}</td>
						<td>{hm(week.minutes)}</td>
						<td>{ramp(week)}</td>
						<td>{week.easier ? 'easier' : GRADE_WORDS[week.grade]}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
{/if}

<style>
	.climb {
		margin: 0;
		min-width: 0;
	}
	svg {
		display: block;
		max-width: 100%;
		overflow: visible;
	}
	.road {
		stroke: var(--color-chart-ink);
		stroke-width: 2;
	}
	.stretch {
		stroke: var(--color-surface);
		stroke-width: 1;
	}
	.easy {
		stroke: var(--color-grade-1);
	}
	.easy-ground {
		fill: var(--color-surface);
	}
	.easy-line {
		stroke: var(--color-grade-1);
		stroke-width: 3;
	}
	.g1 {
		fill: var(--color-grade-1);
	}
	.g2 {
		fill: var(--color-grade-2);
	}
	.g3 {
		fill: var(--color-grade-3);
	}
	.g4 {
		fill: var(--color-grade-4);
	}
	.g5 {
		fill: var(--color-grade-5);
	}
	.g6 {
		fill: var(--color-grade-6);
	}
	.pct {
		font-size: 0.75rem;
		font-weight: 700;
		text-anchor: middle;
		fill: var(--color-text-strong);
	}
	.phase {
		font-size: 0.8rem;
		font-weight: 650;
		fill: var(--color-muted);
	}
	.flag line {
		stroke: var(--color-text-strong);
		stroke-width: 2;
	}
	.flag rect {
		fill: var(--color-text-strong);
	}
	.flag .flag-cloth {
		fill: var(--color-surface);
		stroke: var(--color-text-strong);
	}
	.you line {
		stroke: var(--color-text-strong);
		stroke-width: 2;
	}
	.you rect {
		fill: var(--color-brand-accent);
		stroke: var(--color-text-strong);
	}
	.you text {
		font-size: 0.75rem;
		font-weight: 800;
		text-anchor: middle;
		fill: var(--color-brand-on-accent);
	}
	.you circle {
		fill: var(--color-brand-accent);
		stroke: var(--color-text-strong);
		stroke-width: 2;
	}
	figcaption {
		font-size: 0.88rem;
		color: var(--color-muted);
		margin-top: 0.4rem;
		max-width: 70ch;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-variant-numeric: tabular-nums;
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.key i {
		display: block;
		width: 0.9rem;
		height: 0.75rem;
		border-radius: 2px;
	}
	.key .g2 {
		background: var(--color-grade-2);
	}
	.key .g3 {
		background: var(--color-grade-3);
	}
	.key .g4 {
		background: var(--color-grade-4);
	}
	.key .g5 {
		background: var(--color-grade-5);
	}
	.key .g6 {
		background: var(--color-grade-6);
	}
	.key .easy-swatch {
		border: 1px solid var(--color-grade-1);
		background: repeating-linear-gradient(
			135deg,
			var(--color-grade-1) 0 1.5px,
			transparent 1.5px 4px
		);
	}
	details {
		margin-top: 0.5rem;
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		font-weight: 600;
		cursor: pointer;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: start;
		padding: 0.35rem 0.4rem;
		border-bottom: 1px solid var(--color-border);
	}
	th button {
		font: inherit;
		font-weight: 650;
		color: var(--action);
		background: none;
		border: 0;
		padding: 0.25rem 0;
		min-height: 32px;
		cursor: pointer;
	}
	tr[aria-current] td {
		font-weight: 700;
		background: var(--color-surface-sunken);
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (max-width: 480px) {
		table {
			font-size: 0.82rem;
		}
	}
</style>
