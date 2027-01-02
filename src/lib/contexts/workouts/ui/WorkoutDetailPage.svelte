<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The page of one workout.
-->
<script lang="ts">
	import { libraryName } from '$lib/shared-kernel/library-name';
	import { phrase } from '$lib/ui/phrases';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import { effortOf, emphasisName } from '$lib/shared-kernel/effort';
	import { formatNumber, hours } from '$lib/shared-kernel/format';
	import { sessionTitle } from '$lib/shared-kernel/session-name';
	import { getSport, measuredInWatts, sportName } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import { formatClock, formatPace, paceAtPercent } from '$lib/shared-kernel/units';
	import BackButton from '$lib/ui/BackButton.svelte';
	import type { WorkoutCatalogItemDto, WorkoutDto } from '../application/dto';
	import { drawingOf } from '../application/queries/profile-blocks';
	import type { ProfileSegment, WorkoutProfileDto } from '../application/queries/workout-profile';
	import LibraryIcon from './library/LibraryIcon.svelte';
	import { messages } from './messages';
	import { segmentFill, zoneName } from './viz/palette';
	import { formatValue } from './viz/profile-chart';
	import { stepRows } from './viz/steps';
	import WorkoutPicture from './WorkoutPicture.svelte';

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();

	/** One workout: its shape as the picture, what it asks in three numbers, and its steps. */
	let { id }: { id: string } = $props();

	/** The workout; null while loading. */
	let workout = $state.raw<Result<WorkoutDto> | null>(null);
	/** What it asks at each second; null while loading. */
	let profile = $state.raw<Result<WorkoutProfileDto> | null>(null);
	/** Its row in the library; null when it is not from the library. */
	let entry = $state.raw<WorkoutCatalogItemDto | null>(null);
	/** The power the athlete can hold for about an hour; null when unknown. */
	let ftp = $state<number | null>(null);
	/** The athlete's threshold pace, stored as seconds per kilometre; null when unknown. */
	let paceSeconds = $state<number | null>(null);
	/** Whether it is saved for later. */
	let isSaved = $state(false);
	/** Why saving failed, in words. */
	let saveError = $state('');
	/** The second under the cursor; its step stands out in the list. */
	let time = $state<number | null>(null);

	/** What it asks at each second; null when that could not be worked out. */
	const sampled = $derived(profile?.ok ? profile.value : null);
	/** The steps as rows. */
	const rows = $derived(sampled ? stepRows(sampled) : []);

	$effect(() => {
		void id;
		let active = true;
		workout = profile = entry = null;
		time = null;
		saveError = '';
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
			ftp = thresholds.ok ? (thresholds.value.thresholds.ftp ?? null) : null;
			paceSeconds = thresholds.ok ? (thresholds.value.thresholds.paceSeconds ?? null) : null;
			const read = await workoutProfile(id, ftp, paceSeconds);
			if (active) profile = read;
		})();
		return () => {
			active = false;
		};
	});

	/** Open the recorder with a workout-state hint; the player preselects the same sport. */
	async function openRide(workoutId: string) {
		await goto(resolve('/player'), { state: { workoutId } });
	}

	/** Open the large-step pool guide for a swimming workout. */
	async function openPool(workoutId: string) {
		await goto(resolve('/pool/[id]', { id: workoutId }), {
			state: { ...page.state, workoutId }
		});
	}

	/** Save the workout for later, or remove it from that list. */
	async function toggleSave() {
		const app = await application();
		const changed = await (isSaved ? app.unsaveWorkout(id) : app.saveWorkoutForLater(id));
		saveError = changed.ok ? '' : changed.error;
		if (changed.ok) isSaved = !isSaved;
	}

	/** Whether a distance swim needs a CSS value before its targets can be shown. */
	function needsCss(opened: WorkoutDto): boolean {
		return (
			opened.sport === 'swim' &&
			paceSeconds === null &&
			opened.steps.some((step) => 'metres' in step)
		);
	}

	/** "Hard ride, sweet spot". A workout without a known effort says only its sport. */
	function kindOf(opened: WorkoutDto): string {
		const kind = entry?.emphasis ?? null;
		const effort = kind ? effortOf(kind) : opened.trainingIntensity;
		const label = sportName(opened.sport, opened.sportLabel);
		const sport = effort ? sessionTitle(effort, opened.sport, label) : label;
		const trains = kind ? emphasisName(kind) : '';
		return trains && kind !== 'vo2'
			? `${sport}, ${trains.toLowerCase()}`
			: [sport, trains].filter(Boolean).join(', ');
	}

	/** Two ends of a range, or one value when they are the same. */
	const span = (low: string, high: string) => (low === high ? low : `${low}–${high}`);

	/** Convert a percentage of CSS to a pace per 100 metres. */
	function swimPace(value: number): string {
		return formatPace(paceAtPercent(paceSeconds!, value), 100).replace(' min/', ' /');
	}

	/** The easiest and hardest target, only where the workout gives them. */
	function targetRange(profile: WorkoutProfileDto): string {
		const { axis, segments } = profile;
		const values = segments
			.flatMap(({ fromValue, toValue }) => [fromValue, toValue])
			.filter((value) => value !== null);
		if (!values.length) return '--';
		if (profile.sport === 'swim' && axis === 'percent' && paceSeconds) {
			const paces = values.map((value) => paceAtPercent(paceSeconds!, value));
			const ends = [Math.min(...paces), Math.max(...paces)] as const;
			return `${span(formatPace(ends[0], 100).split(' ')[0], formatPace(ends[1], 100).split(' ')[0])} /100 m`;
		}
		const ends = [Math.min(...values), Math.max(...values)] as const;
		if (axis === 'pace') {
			const sport = getSport(profile.sport);
			const metres = sport.ok ? (sport.value.paceMetres ?? 1000) : 1000;
			/** Format one pace using the sport's distance unit. */
			const pace = (value: number) =>
				metres === 1000 ? formatClock(value) : formatPace(value, metres).split(' ')[0];
			return `${span(pace(ends[0]), pace(ends[1]))} ${metres === 1000 ? '/km' : `/${metres} m`}`;
		}
		const range = span(String(Math.round(ends[0])), String(Math.round(ends[1])));
		return axis === 'percent' ? `${range}%` : `${range} ${axis === 'watts' ? 'W' : 'bpm'}`;
	}

	/** The prescribed cadence; null when no step has one. */
	function cadenceRange({ segments }: WorkoutProfileDto): string | null {
		const values = segments.map(({ cadence }) => cadence ?? 0).filter((value) => value > 0);
		if (!values.length) return null;
		return `${span(String(Math.min(...values)), String(Math.max(...values)))} rpm`;
	}

	/** What one step asks, in words. */
	function targetOf(from: WorkoutProfileDto, step: ProfileSegment): string {
		/** Format one target, converting swimming percentages to pace when CSS is known. */
		const format = (value: number | null) =>
			from.sport === 'swim' && from.axis === 'percent' && paceSeconds && value !== null
				? swimPace(value)
				: formatValue(from, value);
		const ends = [format(step.fromValue), format(step.toValue)];
		const target = ends[0] === ends[1] ? ends[0] : ends.join(' → ');
		return step.cadence ? `${target}, ${step.cadence} rpm` : target!;
	}

	/** Whether the cursor is in this part of the workout. */
	const isAt = (start: number, end: number) => time !== null && time >= start && time < end;
</script>

{#snippet part(fill: string, length: string, target: string, zone: string | null)}
	<span class="part">
		<span class="dot" style:background={fill}></span>
		<strong>{length}</strong>
		<span>{target}</span>
		{#if zone}<span class="zone">{zone}</span>{/if}
	</span>
{/snippet}

<div class="workout-page">
	{#if !workout?.ok}
		<div class="message">
			<BackButton href={resolve('/library')} />
			{#if workout}
				<p role="alert">{phrase(m.open_failed(workout.error))}</p>
			{:else}
				<p role="status">{m.opening}</p>
			{/if}
		</div>
	{:else}
		{const opened = $derived(workout.value)}
		{const title = $derived(libraryName(opened.id, entry?.title ?? opened.name))}
		<div class="picture">
			<div class="tools">
				<BackButton href={resolve('/library')} />
				<button
					type="button"
					class="save"
					aria-label={m.save}
					aria-pressed={isSaved}
					onclick={toggleSave}
				>
					<LibraryIcon name="mark" />
				</button>
			</div>
			{#if sampled}
				<WorkoutPicture
					drawing={drawingOf(sampled, ftp)}
					profile={sampled}
					label={m.picture_label(title)}
					threshold={measuredInWatts(opened.sport) && ftp
						? m.threshold_ftp(Math.round(ftp))
						: m.threshold}
					bind:time
				/>
			{:else if profile && !profile.ok}
				<p class="failure" role="status">
					{needsCss(opened) ? m.css_required : phrase(profile.error)}
				</p>
			{/if}
		</div>

		<div class="panel">
			<h1>{title}</h1>
			<p class="kind">{kindOf(opened)}</p>
			<dl class="numbers">
				<div>
					<dt>{m.time}</dt>
					<dd>{hours(opened.minutes)}</dd>
				</div>
				<div>
					<dt>{m.load}</dt>
					<dd>{entry?.estimatedTss == null ? '--' : Math.round(entry.estimatedTss)}</dd>
				</div>
				<div>
					<dt>{m.target}</dt>
					<dd>{sampled ? targetRange(sampled) : '--'}</dd>
				</div>
			</dl>
			<button
				type="button"
				class="go"
				onclick={() => (opened.sport === 'swim' ? openPool(opened.id) : openRide(opened.id))}
			>
				{opened.sport === 'swim' ? m.at_pool : m.start}
			</button>
			{#if saveError}<p role="alert">{phrase(saveError)}</p>{/if}

			<section class="structure" aria-labelledby="steps-heading">
				<h2 id="steps-heading">{m.steps}</h2>
				<ol>
					{#if sampled && entry}
						{#each rows as row (row.start)}
							<li class={{ at: isAt(row.start, row.end) }}>
								{#if row.repeat > 1}<strong class="repeat">{row.repeat} ×</strong>{/if}
								<span class="parts">
									{#each row.parts as step (step.start)}
										{@render part(
											segmentFill(step),
											formatClock(step.end - step.start),
											targetOf(sampled, step),
											zoneName(step.zone)
										)}
									{/each}
								</span>
							</li>
						{/each}
					{:else}
						<!-- Your own workout shows its targets as you wrote them. -->
						{#each opened.steps as step, index (index)}
							{const drawn = $derived(sampled?.segments[index])}
							<li class={{ at: drawn && isAt(drawn.start, drawn.end) }}>
								<span class="parts">
									{@render part(
										segmentFill({ zone: drawn?.zone ?? null }),
										'metres' in step
											? `${step.metres} m${step.restSeconds ? ` + ${step.restSeconds}s rest` : ''}`
											: `${step.minutes} min`,
										opened.targets[index]!,
										zoneName(drawn?.zone ?? null)
									)}
								</span>
							</li>
						{/each}
					{/if}
				</ol>
			</section>

			<dl class="facts">
				{#if entry}
					<div>
						<dt>{m.intensity_factor}</dt>
						<dd>{entry.if == null ? '--' : formatNumber(entry.if, 2, true)}</dd>
					</div>
				{/if}
				{#if sampled && cadenceRange(sampled)}
					<div>
						<dt>{m.cadence}</dt>
						<dd>{cadenceRange(sampled)}</dd>
					</div>
				{/if}
			</dl>
			<a class="devices" href={resolve('/settings#devices')}>{m.connect_devices}</a>
		</div>
	{/if}
</div>

<style>
	.workout-page {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		margin-inline: 0;
		background: var(--color-surface);
	}
	.message {
		padding: 0.75rem 1rem;
	}
	.picture {
		position: relative;
		flex: none;
		height: clamp(14rem, 44dvh, 26rem);
		background: var(--color-surface-sunken);
	}
	.tools {
		position: absolute;
		z-index: 1;
		inset: 0.75rem 1rem auto;
		display: flex;
		justify-content: space-between;
		pointer-events: none;
	}
	.tools > :global(*) {
		pointer-events: auto;
	}
	.save {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: 0 2px 12px var(--color-lift-soft);
		cursor: pointer;
	}
	.save[aria-pressed='true'] :global(svg) {
		fill: currentColor;
	}
	.failure {
		margin: 0;
		padding: 5rem 1rem 1rem;
	}
	.panel {
		display: flex;
		flex-direction: column;
		padding: 1.25rem 1.25rem 2rem;
	}
	h1 {
		margin: 0;
		font-size: 1.625rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	h2 {
		margin: 0 0 0.25rem;
		font-size: 1.0625rem;
		letter-spacing: 0;
	}
	.kind {
		margin: 0.25rem 0 0;
		color: var(--color-muted);
	}
	dl,
	dd,
	ol {
		margin: 0;
		padding: 0;
	}
	dt {
		color: var(--color-muted);
	}
	dd {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.numbers {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-block: 1rem;
	}
	.numbers dt {
		font-size: 0.9375rem;
	}
	.numbers dd {
		font-size: 1.25rem;
		white-space: nowrap;
	}
	.structure {
		margin-top: 1.75rem;
	}
	ol {
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 48px;
		margin-inline: -0.75rem;
		padding: 0.5rem 0.75rem;
		border-radius: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	li.at {
		background: var(--color-surface-sunken);
	}
	.repeat {
		flex: none;
		font-size: 1.0625rem;
	}
	.parts {
		display: grid;
		flex: 1;
		gap: 0.35rem;
		min-width: 0;
	}
	.part {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.6rem;
	}
	.dot {
		flex: none;
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 0.2rem;
	}
	.part strong {
		min-width: 3.25rem;
	}
	.zone {
		margin-left: auto;
		color: var(--color-muted);
	}
	.facts {
		margin-top: 1rem;
	}
	.facts div,
	.devices {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 48px;
		border-top: 1px solid var(--color-border-soft);
	}
	.devices {
		color: var(--color-text);
		font-weight: 600;
		text-decoration: none;
	}
	.devices::after {
		content: '';
		width: 0.55rem;
		height: 0.55rem;
		margin-right: 0.2rem;
		border: solid var(--color-muted);
		border-width: 2px 2px 0 0;
		transform: rotate(45deg);
	}
	@media (min-width: 900px) {
		.workout-page {
			flex: 1;
			flex-direction: row;
			min-height: 0;
		}
		.picture {
			flex: 1;
			height: auto;
			min-width: 0;
		}
		.panel {
			flex: 0 0 26rem;
			box-sizing: border-box;
			overflow-y: auto;
			padding: 1.75rem 1.75rem 2rem;
		}
	}
</style>
