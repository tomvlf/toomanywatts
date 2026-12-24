<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import type { Result } from '$lib/shared-kernel/types';
	import type { WorkoutCatalogItemDto, WorkoutDto } from '../application/dto';
	import type { WorkoutProfileDto, Zone } from '../application/queries/workout-profile';
	import WorkoutProfileChart from './WorkoutProfileChart.svelte';
	import { formatClock, formatValue } from './viz/profile-chart';
	import { segmentFill, unprescribedFill, zoneName } from './viz/palette';

	/**
	 * Reference-style workout detail: a compact hero with exact metrics, a full-width
	 * session-shape chart, and coach/structure cards below. It shares both workout detail
	 * routes so the library and catalog never drift apart.
	 * The title prefers the index entry (D5); stored workouts keep their stored name.
	 * Back always goes to Library.
	 */
	let { id }: { id: string } = $props();

	let workout = $state<Result<WorkoutDto> | null>(null);
	let profile = $state<Result<WorkoutProfileDto> | null>(null);
	let entry = $state<WorkoutCatalogItemDto | null>(null);
	let isSaved = $state(false);

	const labels = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' } as const;
	const emphasisLabels: Record<string, string> = {
		recovery: 'Recovery',
		endurance: 'Endurance',
		tempo: 'Tempo',
		sweetspot: 'Sweet spot',
		threshold: 'Threshold',
		vo2: 'VO2 max',
		anaerobic: 'Anaerobic',
		test: 'Fitness test'
	};

	$effect(() => {
		void id;
		let active = true;
		workout = profile = entry = null;
		void (async () => {
			const app = await application();
			const opened = await app.get(id);
			if (!active) return;
			workout = opened;
			if (!opened.ok) return;
			const saved = await app.readSavedWorkouts();
			if (active && saved.ok) isSaved = saved.value.includes(id);
			const catalog = await app.listCatalog({ sport: opened.value.sport });
			if (!active) return;
			entry = catalog.ok
				? (catalog.value.items.find((item) => item.id === id && item.source === 'library') ?? null)
				: null;
			const thresholds = await app.readCurrentThresholds(opened.value.sport);
			if (!active) return;
			const ftp = thresholds.ok ? (thresholds.value.thresholds.ftp ?? null) : null;
			const sampled = await workoutProfile(id, ftp);
			if (active) profile = sampled;
		})();
		return () => {
			active = false;
		};
	});

	/** Open the recorder with a workout-state hint; the player preselects the same sport. */
	async function openRide(workoutId: string) {
		await goto(resolve('/player'), { state: { workoutId } });
	}

	/** Toggle the saved state of this workout (Phase 7). */
	async function toggleSave() {
		const app = await application();
		if (isSaved) {
			await app.unsaveWorkout(id);
			isSaved = false;
		} else {
			await app.saveWorkoutForLater(id);
			isSaved = true;
		}
	}

	/** Count display stages from the profile segments, not from raw workout internals. */
	function intervalCount(sampled: WorkoutProfileDto): number {
		return (
			sampled.segments.filter((segment) => segment.phase === 'main').length ||
			sampled.segments.length
		);
	}

	/** Show a known target range only where the profile gives measured values. */
	function targetRange(sampled: WorkoutProfileDto): string {
		const values = sampled.segments.flatMap((segment) =>
			[segment.fromValue, segment.toValue].filter((value): value is number => value != null)
		);
		if (!values.length) return '--';
		const low = Math.min(...values);
		const high = Math.max(...values);
		if (sampled.axis === 'watts') return `${Math.round(low)}–${Math.round(high)} W`;
		if (sampled.axis === 'percent') return `${Math.round(low)}–${Math.round(high)}% FTP`;
		if (sampled.axis === 'pace') return `${formatClock(low)}–${formatClock(high)} min/km`;
		return `${Math.round(low)}–${Math.round(high)} bpm`;
	}

	function cadenceLabel(sampled: WorkoutProfileDto): string {
		if (sampled.sport !== 'ride') return 'Effort';
		const values = sampled.segments
			.map((segment) => segment.cadence)
			.filter((value): value is number => value != null && value > 0);
		if (!values.length) return 'Self-selected';
		const min = Math.min(...values);
		const max = Math.max(...values);
		const range = min === max ? `${min} rpm` : `${min}–${max} rpm`;
		return values.length < sampled.segments.length ? `${range} / self-selected` : range;
	}

	type StructureRow = Readonly<{
		start: number;
		end: number;
		duration: number;
		repeat: number;
		from: string;
		to: string;
		cadence: number | null;
		zone: Zone | null;
		/** The first step's colour in the profile chart, so the bullet matches its bar. */
		fill: string;
	}>;

	/** Collapse repeated two-step pairs and identical segments into reference-style stages. */
	function structureRows(sampled: WorkoutProfileDto): readonly StructureRow[] {
		const segments = sampled.segments;
		const rows: StructureRow[] = [];
		const key = (segment: (typeof segments)[number]) =>
			[
				segment.fromValue,
				segment.toValue,
				segment.cadence ?? null,
				segment.zone ?? null,
				segment.phase
			].join('|');
		let index = 0;
		while (index < segments.length) {
			const first = segments[index];
			const second = segments[index + 1];
			if (second && key(first) !== key(second)) {
				const secondKey = key(second);
				let pairCount = 0;
				let cursor = index;
				while (
					cursor + 1 < segments.length &&
					key(segments[cursor]) === key(first) &&
					key(segments[cursor + 1]) === secondKey
				) {
					pairCount++;
					cursor += 2;
				}
				if (pairCount >= 2) {
					const from = formatValue(sampled, first.fromValue);
					const to = formatValue(sampled, first.toValue);
					const from2 = formatValue(sampled, second.fromValue);
					const to2 = formatValue(sampled, second.toValue);
					rows.push({
						start: first.start,
						end: segments[cursor - 1].end,
						duration: segments[cursor - 1].end - first.start,
						repeat: pairCount,
						from: `${from === to ? from : `${from} → ${to}`} / ${from2 === to2 ? from2 : `${from2} → ${to2}`}`,
						to: '',
						cadence: first.cadence ?? second.cadence ?? null,
						zone: first.zone,
						fill: segmentFill(first)
					});
					index = cursor;
					continue;
				}
			}
			const firstKey = key(first);
			let cursor = index + 1;
			while (cursor < segments.length && key(segments[cursor]) === firstKey) cursor++;
			const count = cursor - index;
			if (count > 1) {
				const from = formatValue(sampled, first.fromValue);
				const to = formatValue(sampled, first.toValue);
				rows.push({
					start: first.start,
					end: segments[cursor - 1].end,
					duration: segments[cursor - 1].end - first.start,
					repeat: count,
					from: from === to ? from : `${from} → ${to}`,
					to: '',
					cadence: first.cadence ?? null,
					zone: first.zone,
					fill: segmentFill(first)
				});
			} else {
				const from = formatValue(sampled, first.fromValue);
				const to = formatValue(sampled, first.toValue);
				rows.push({
					start: first.start,
					end: first.end,
					duration: first.end - first.start,
					repeat: 1,
					from: from === to ? from : `${from} → ${to}`,
					to: '',
					cadence: first.cadence ?? null,
					zone: first.zone,
					fill: segmentFill(first)
				});
			}
			index = cursor;
		}
		return rows;
	}

	let structure = $derived(profile?.ok ? structureRows(profile.value) : []);

	function notes(opened: WorkoutDto, catalog: WorkoutCatalogItemDto | null): string {
		if (catalog?.emphasis)
			return `${emphasisLabels[catalog.emphasis]} workout${catalog.difficulty ? ` · ${labels[catalog.difficulty].toLowerCase()} difficulty` : ''}.`;
		if (opened.trainingIntensity)
			return `${opened.trainingIntensity === 'easy' ? 'Easy' : 'Hard'} workout · no calibrated TSS in the local record.`;
		return 'No description supplied.';
	}
</script>

<div class="workout-detail-page">
	<a class="back" href={resolve('/library')}>Library</a>
	{#if workout === null}
		<p role="status">Opening workout...</p>
	{:else if !workout.ok}
		<p role="alert">Couldn't open the workout. {workout.error}</p>
	{:else}
		{@const opened = workout.value}
		<p class="eyebrow">Know the work ahead</p>
		<h1 class="visually-hidden">Workout details</h1>

		<header class="hero">
			<div class="hero-copy">
				<p class="category">
					{entry?.emphasis
						? emphasisLabels[entry.emphasis]
						: entry?.difficulty
							? labels[entry.difficulty]
							: 'Workout'}
					· {opened.sport === 'ride' ? 'Indoor cycling' : 'Running'}
				</p>
				<h2>{entry?.title ?? opened.name}</h2>
				<p class="status">
					{opened.sportLabel} · {Math.round(opened.minutes)} min
				</p>
			</div>

			{#if profile?.ok}
				<dl class="metrics">
					<div>
						<dt>Duration</dt>
						<dd>{Math.round(opened.minutes)} min</dd>
					</div>
					<div>
						<dt>Intervals</dt>
						<dd>{intervalCount(profile.value)}</dd>
					</div>
					<div>
						<dt>Target range</dt>
						<dd>{targetRange(profile.value)}</dd>
					</div>
					<div>
						<dt>Cadence</dt>
						<dd>{cadenceLabel(profile.value)}</dd>
					</div>
				</dl>
			{:else}
				<dl class="metrics">
					<div>
						<dt>Duration</dt>
						<dd>{Math.round(opened.minutes)} min</dd>
					</div>
					<div>
						<dt>Intervals</dt>
						<dd>--</dd>
					</div>
					<div>
						<dt>Target range</dt>
						<dd>--</dd>
					</div>
					<div>
						<dt>Cadence</dt>
						<dd>{opened.sport === 'ride' ? 'Self-selected' : 'Effort'}</dd>
					</div>
				</dl>
			{/if}

			<div class="actions">
				<button type="button" class="primary" onclick={() => openRide(opened.id)}>Open ride</button>
				<button
					type="button"
					class="secondary"
					aria-pressed={isSaved}
					onclick={toggleSave}
				>
					{isSaved ? 'Saved' : 'Save'}
				</button>
				<a class="secondary" href={resolve('/settings#devices')}>Connect devices</a>
			</div>
		</header>

		<section class="profile-panel" aria-labelledby="profile-heading">
			<div class="section-head">
				<div>
					<p class="eyebrow">Session shape</p>
					<h2 id="profile-heading">{opened.sport === 'ride' ? 'Power profile' : 'Pace profile'}</h2>
				</div>
				<span>
					{opened.sport === 'ride' ? 'FTP-relative targets' : 'Pace / effort prescription'}
				</span>
			</div>
			{#if profile === null}
				<p role="status">Sampling the target profile...</p>
			{:else if profile.ok}
				<WorkoutProfileChart
					profile={profile.value}
					label="{opened.name} target profile"
					height={190}
				/>
			{:else}
				<p role="alert">{profile.error}</p>
			{/if}
		</section>

		<div class="detail-grid">
			<section class="notes" aria-label="Training load">
				<div class="section-head">
					<div>
						<p class="eyebrow">Training load</p>
						<h2 id="training-load-heading">Coach brief</h2>
					</div>
				</div>
				<dl class="training-load">
					<div>
						<dt>TSS at threshold</dt>
						<dd>{entry?.estimatedTss == null ? '--' : Math.round(entry.estimatedTss)}</dd>
					</div>
					<div>
						<dt>Intensity factor</dt>
						<dd>{entry?.if == null ? '--' : entry.if.toFixed(2)}</dd>
					</div>
					<div>
						<dt>Difficulty</dt>
						<dd>{entry?.difficulty ? labels[entry.difficulty] : '--'}</dd>
					</div>
					<div>
						<dt>Emphasis</dt>
						<dd>{entry?.emphasis ? emphasisLabels[entry.emphasis] : '--'}</dd>
					</div>
				</dl>
				<p class="workout-notes">{notes(opened, entry)}</p>
			</section>

			<section class="structure" aria-labelledby="steps-heading">
				<div class="section-head">
					<div>
						<p class="eyebrow">
							{profile?.ok ? `${structure.length} stages` : 'Workout stages'}
						</p>
						<h2 id="steps-heading">Workout structure</h2>
					</div>
				</div>
				{#if profile === null}
					<p role="status">Sampling the steps...</p>
				{:else if !entry}
					<!-- Local workouts list their stored targets verbatim; the profile only colours them. -->
					{@const segments = profile.ok ? profile.value.segments : []}
					<ol>
						{#each opened.steps as step, index (index)}
							{@const segment = segments[index]}
							<li>
								<span class="block-number">{String(index + 1).padStart(2, '0')}</span>
								<span
									class="block-dot"
									style="background: {segment ? segmentFill(segment) : unprescribedFill}"
								></span>
								<div>
									<strong>{step.minutes} min</strong>
									<span>
										{opened.targets[index]}{zoneName(segment?.zone ?? null)
											? ` · ${zoneName(segment?.zone ?? null)}`
											: ''}
									</span>
								</div>
								<span class="block-time">{step.minutes} min</span>
							</li>
						{/each}
					</ol>
				{:else if profile.ok}
					<ol>
						{#each structure as row, index (index)}
							<li>
								<span class="block-number">{String(index + 1).padStart(2, '0')}</span>
								<span class="block-dot" style="background: {row.fill}"></span>
								<div>
									<strong>
										{row.repeat > 1 ? `${row.repeat} × ` : ''}
										{formatClock(row.duration)}
									</strong>
									<span>
										{row.from}{row.cadence != null ? ` · ${row.cadence} rpm` : ''}{zoneName(
											row.zone
										)
											? ` · ${zoneName(row.zone)}`
											: ''}
									</span>
								</div>
								<span class="block-time">{formatClock(row.start)}–{formatClock(row.end)}</span>
							</li>
						{/each}
					</ol>
				{:else}
					<ol>
						{#each opened.steps as step, index (index)}
							<li>
								<span class="block-number">{String(index + 1).padStart(2, '0')}</span>
								<div>
									<strong>{step.minutes} min</strong>
									<span>{opened.targets[index]}</span>
								</div>
							</li>
						{/each}
					</ol>
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.workout-detail-page {
		min-width: 0;
	}
	.back {
		margin-bottom: 0.5rem;
	}
	.eyebrow {
		margin: 0 0 0.35rem;
		color: var(--color-muted);
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	h1 {
		margin: 0 0 1.25rem;
		overflow-wrap: anywhere;
	}
	h2 {
		margin: 0;
	}
	.hero {
		display: grid;
		grid-template-columns: minmax(260px, 1.1fr) minmax(420px, 1.6fr) auto;
		gap: 1.25rem;
		align-items: center;
		padding: clamp(1.25rem, 3vw, 2rem);
		border: 1px solid var(--color-border);
		border-radius: 1.1rem;
		background: var(--color-surface);
		box-shadow: 0 12px 34px var(--color-shadow-soft);
	}
	.category {
		margin: 0 0 0.25rem;
		color: var(--color-muted);
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.hero h2 {
		font-size: clamp(2rem, 4vw, 3.25rem);
		line-height: 1;
		letter-spacing: -0.055em;
		overflow-wrap: anywhere;
	}
	.status {
		margin: 0.75rem 0 0;
		color: var(--color-muted);
	}
	.metrics {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		margin: 0;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
	}
	.metrics div {
		min-width: 0;
		padding: 0.75rem;
		border-right: 1px solid var(--color-border);
	}
	.metrics div:last-child {
		border-right: 0;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	dd {
		margin: 0.25rem 0 0;
		font-size: 1.05rem;
		font-weight: 760;
		font-variant-numeric: tabular-nums;
	}
	.actions {
		display: grid;
		gap: 0.5rem;
		min-width: 10rem;
	}
	.actions button,
	.actions a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 48px;
		padding: 0.65rem 1rem;
		border: 1px solid var(--color-border);
		border-radius: 0.65rem;
		font: inherit;
		font-weight: 760;
		text-decoration: none;
	}
	.actions .primary {
		border-color: var(--action);
		background: var(--action);
		color: var(--color-on-action);
	}
	.actions .secondary {
		background: var(--color-surface);
		color: var(--color-text);
	}
	.profile-panel,
	.notes,
	.structure {
		margin-top: 1rem;
		padding: clamp(1rem, 2.5vw, 1.5rem);
		border: 1px solid var(--color-border);
		border-radius: 1.1rem;
		background: var(--color-surface);
	}
	.section-head {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.75rem;
	}
	.section-head h2 {
		font-size: 1.25rem;
	}
	.section-head > span {
		color: var(--color-muted);
		font-size: 0.82rem;
	}
	.detail-grid {
		display: grid;
		grid-template-columns: minmax(250px, 0.8fr) minmax(0, 1.7fr);
		gap: 1rem;
	}
	.training-load {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem 1rem;
		margin: 0;
	}
	.workout-notes {
		margin: 1rem 0 0;
		color: var(--color-muted);
		line-height: 1.65;
	}
	.structure ol {
		display: grid;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.structure li {
		display: grid;
		grid-template-columns: 1.5rem 0.45rem minmax(0, 1fr) auto;
		gap: 0.65rem;
		align-items: center;
		min-height: 52px;
		padding: 0.45rem 0.6rem;
		border: 1px solid var(--color-border);
		border-radius: 0.65rem;
		background: var(--color-surface-raised);
	}
	.block-number {
		color: var(--color-muted);
		font-size: 0.68rem;
		font-variant-numeric: tabular-nums;
	}
	.block-dot {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
	}
	.structure li div {
		display: grid;
		min-width: 0;
	}
	.structure li strong,
	.block-time {
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}
	.structure li div span {
		color: var(--color-muted);
		font-size: 0.75rem;
	}
	@media (max-width: 1100px) {
		.hero {
			grid-template-columns: minmax(240px, 1fr) minmax(360px, 1.3fr);
		}
		.actions {
			grid-column: 1 / -1;
			grid-template-columns: repeat(2, minmax(160px, 220px));
		}
	}
	@media (max-width: 760px) {
		h1 {
			font-size: clamp(2.25rem, 11vw, 3.25rem);
		}
		.hero {
			grid-template-columns: minmax(0, 1fr);
		}
		.metrics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.metrics div:nth-child(2) {
			border-right: 0;
		}
		.metrics div:nth-child(-n + 2) {
			border-bottom: 1px solid var(--color-border);
		}
		.actions {
			grid-column: auto;
			grid-template-columns: 1fr 1fr;
		}
		.detail-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.structure li {
			grid-template-columns: 1.25rem 0.4rem minmax(0, 1fr);
		}
		.block-time {
			grid-column: 3;
		}
	}
</style>
