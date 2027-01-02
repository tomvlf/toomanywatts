<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, integrations, selectedSport } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import type {
		ActivityDetailDto,
		ActivityNeighbour
	} from '$lib/contexts/analysis/application/queries/activity-detail';
	import type { Land } from '$lib/contexts/analysis/application/queries/activity-streams';
	import CalculationNotes from '$lib/contexts/analysis/ui/activity/CalculationNotes.svelte';
	import MapSheet from '$lib/contexts/analysis/ui/activity/MapSheet.svelte';
	import SheetDialog from '$lib/contexts/analysis/ui/activity/SheetDialog.svelte';
	import SheetLinks, { type SheetLink } from '$lib/contexts/analysis/ui/activity/SheetLinks.svelte';
	import SheetEffortRating from '$lib/contexts/analysis/ui/activity/SheetEffortRating.svelte';
	import {
		effortRows,
		headline,
		numberGroups,
		sheetTotals
	} from '$lib/contexts/analysis/ui/activity/sheet-numbers';
	import { paceOver } from '$lib/contexts/analysis/ui/activity/sheet-format';
	import { weekLineName } from '$lib/contexts/coaching/ui/calendar/format';
	import { formatDateTime, hours } from '$lib/shared-kernel/format';
	import { formatClock } from '$lib/shared-kernel/units';
	import { workoutTitles } from '$lib/planned-workout';
	import UploadToIntervals from '$lib/contexts/integrations/ui/UploadToIntervals.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { COURSE_KINDS, type CourseSource } from '$lib/contexts/riding/application/dto';
	import { getSport, hasNoun, sportId, sportName, sportNoun } from '$lib/shared-kernel/sports';
	import { messages } from '$lib/contexts/analysis/ui/messages';
	import { loadLand } from '../route-picture';
	import { startAgain } from '../../start-road';
	import { againFrom } from './again';
	import { loadActivity, type ActivityPicture } from './load-activity';

	/** One saved activity on the map and sheet, with what the app can do with it. */
	let { detail }: { detail: ActivityDetailDto } = $props();
	const m = messages();

	// The basemap is an app-shell setting; Analysis only receives the tiles to draw.
	const tiles = basemapTiles();

	/** The activity as it is stored. */
	const record = $derived(detail.recording);
	/** The metres this sport writes its pace over; false when it shows its speed. */
	const pace = $derived(paceOver(detail.sport));
	/** The name of the sport. */
	const sportLabel = $derived(
		detail.sport
			? sportName(detail.sport.id, detail.sport.label)
			: record.sport
				? sportName(record.sport, record.sport)
				: m.activity
	);

	/** "ride", "run": the word for one of them; null for a sport without a word of its own. */
	const noun = $derived.by(() => {
		const sport = detail.sport?.id ?? record.sport;
		return sport && hasNoun(sport) ? sportNoun(sport, sportLabel) : null;
	});

	/** The samples and the route; null while they are read. */
	let picture = $state.raw<ActivityPicture | null>(null);
	/** The land around the route; null until it is made. */
	let land = $state.raw<Land | null>(null);
	/** What went wrong, in words. */
	let failure = $state('');
	/** Why the week could not be read, in words. */
	let weekFailure = $state('');
	/** The road an indoor ride followed; null for none, undefined while it is read. */
	let followed = $state.raw<CourseSource | null>();
	/** Where an indoor ride took place on screen: "indoor on Mur du Loup". */
	const course = $derived(followed ? m.indoor_on(record.name ?? COURSE_KINDS[followed.kind]) : '');
	/** What Start repeats, once the workout, the road and the track are known; null for nothing. */
	const again = $derived(
		picture && followed !== undefined
			? againFrom({
					id: record.id,
					sport: record.sport,
					workout: picture.workout && {
						id: picture.workout.record.workoutId,
						name: picture.workout.name
					},
					course: followed,
					measuredRoad: picture.measuredRoad
				})
			: null
	);
	/** Uploading needs a connected account; without one there is nothing to press. */
	let connected = $state(false);
	/** How far the calculation is; null when it is done. */
	let job = $state<Readonly<{ state: string; error: string | null }> | null>(null);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	let deleteFailure = $state('');

	/** The planned workout this activity did and its week. A simulated one counts in neither. */
	let belongsTo = $state.raw<readonly SheetLink[]>([]);
	/** Reads the planned workout and the week. */
	async function readBelongsTo(): Promise<readonly SheetLink[]> {
		if (record.simulated || record.recordedAt == null) return [];
		const week = await (
			await application()
		).activityWeek(record.id, record.recordedAt, record.plannedSessionId);
		if (!week.ok) throw Error(week.error);
		const { day, weekStart, today, time, planned } = week.value;
		const title = planned && (await workoutTitles([planned.workoutId])).get(planned.workoutId);
		return [
			...(planned && title
				? [
						{
							name: m.planned_colon(title),
							value: hours(planned.minutes),
							href: resolve('/workout/[id]', { id: planned.workoutId })
						}
					]
				: []),
			{
				name: weekLineName(weekStart, today),
				value: time,
				href: `${resolve('/calendar')}?day=${day}`
			}
		];
	}

	$effect(() => {
		let live = true;
		void readBelongsTo().then(
			(links) => {
				if (live) belongsTo = links;
			},
			(error: unknown) => {
				if (live) weekFailure = m.couldnt_read_week(String(error));
			}
		);
		void (async () => {
			try {
				const loaded = await loadActivity(detail);
				if (!live) return;
				picture = loaded;
				const made = await loadLand(loaded);
				if (live) land = made;
			} catch (error) {
				if (live) failure = m.couldnt_read_activity(String(error));
			}
		})();
		void (async () => {
			const found = await (await import('$lib/activity')).readRideCourse(record.id);
			if (!live) return;
			if (!found.ok) failure = found.error;
			followed = found.ok ? found.value : null;
		})();
		void (async () => {
			if (record.analysis) return;
			const found = await (await application()).analysisJob('performance', record.id);
			if (live && found.ok && found.value?.state !== 'done')
				job = { state: found.value?.state ?? 'waiting', error: found.value?.lastError ?? null };
		})();
		void (async () => {
			const connection = await (await integrations()).connection();
			if (live) connected = connection.ok && connection.value !== null;
		})();
		return () => {
			live = false;
		};
	});

	/** The title of the page. */
	const title = $derived(
		`${record.name ?? picture?.workout?.name ?? sportLabel}${record.simulated ? m.simulated_suffix : ''}`
	);
	/** The day, and the road of an indoor ride. */
	const when = $derived(
		[
			record.recordedAt == null ? null : formatDateTime(record.recordedAt, 'weekdayDate'),
			record.typed ? m.typed_in : null,
			course || null
		]
			.filter(Boolean)
			.join(', ')
	);
	/** The link to the activity before or after this one. */
	const neighbour = (other: ActivityNeighbour | null) => {
		if (!other) return null;
		const sport = getSport(sportId(other.sport));
		return {
			href: resolve('/activity/[id]', { id: other.id }),
			label: `${sport.ok ? sportName(sport.value.id, sport.value.label) : other.sport}, ${formatDateTime(other.recordedAt, 'weekdayDate')}`
		};
	};

	/** The averages of the whole activity. */
	const measured = $derived(picture?.measured ?? null);
	/** Time, distance, climbing and speed. */
	const totals = $derived.by(() => {
		const progress = picture?.series?.route?.progress;
		const last = (progress?.metres.length ?? 0) - 1;
		return sheetTotals(
			detail,
			progress && last >= 0
				? {
						metres: progress.metres[last],
						climbedM: progress.measuredClimb ? progress.climbed[last] : null
					}
				: null
		);
	});
	/** The climbs of an activity whose list shows its intervals or kilometres instead. */
	const climbsApart = $derived(
		picture?.rows?.rows.some(({ kind }) => kind === 'climb')
			? []
			: (picture?.climbs ?? []).map(({ id, name, durationMs }) => ({
					name,
					value: formatClock(durationMs === null ? null : durationMs / 1000),
					href: resolve('/climbs/[id]', { id })
				}))
	);
	/** What to show when nothing was measured. */
	const nothing = $derived(picture && !picture.series && !record.typed ? m.no_samples : null);

	/** Delete after confirmation, show a failure, or return to the activity list. */
	async function removeActivity() {
		deleting = true;
		deleteFailure = '';
		try {
			const result = await (await application()).deleteActivity(record.id);
			if (!result.ok) {
				deleteFailure = result.error;
				deleting = false;
				return;
			}
		} catch (error) {
			deleteFailure = m.couldnt_delete_activity(String(error));
			deleting = false;
			return;
		}
		confirmingDelete = false;
		await goto(resolve('/activities'));
	}
</script>

<MapSheet
	{title}
	{when}
	older={neighbour(detail.older)}
	newer={neighbour(detail.newer)}
	headline={headline(detail, totals, measured)}
	activity={noun}
	{pace}
	series={picture?.series ?? null}
	plane={picture?.plane ?? null}
	frame={picture?.frame ?? null}
	{land}
	{tiles}
	names={(picture?.climbs ?? []).map(({ name, span }) => ({ name, at: span.to }))}
	whole={{
		power: measured?.avgPower ?? null,
		hr: measured?.avgHr ?? null,
		speed: totals.speed,
		cadence: measured?.avgCadence ?? null,
		elevation: totals.climbedM
	}}
	rows={picture?.rows ?? null}
	zones={picture?.zones ?? []}
	zoneOf={picture?.zoneOf ?? null}
	efforts={detail.curve ? effortRows(detail.curve, picture?.bests ?? []) : []}
	groups={numberGroups(detail, totals, measured)}
	summarize={async (span) => {
		const answer = await picture!.streams!.ranges([span]);
		return answer.ok ? { ok: true, value: answer.value[0] } : answer;
	}}
	{nothing}
	onstart={again && (() => startAgain(again))}
	ondelete={() => {
		deleteFailure = '';
		confirmingDelete = true;
	}}
	climbHref={(id) => resolve('/climbs/[id]', { id })}
>
	{#snippet belongs()}
		{#if belongsTo.length}<SheetLinks label={m.belongs_to} links={belongsTo} />{/if}
	{/snippet}
	{#snippet notices()}
		{#if job?.state === 'failed'}
			<p role="alert">
				{phrase(m.couldnt_analyze(job.error ?? m.no_reason_recorded))}
				{m.retry_in}
				<a href={resolve('/settings#analysis')}>{m.settings}</a>.
			</p>
		{:else if job}
			<p role="status">{m.analyzing}</p>
		{/if}
		{#each [failure, weekFailure, ...(picture?.problems ?? [])].filter(Boolean) as problem (problem)}
			<p role="alert">{phrase(problem)}</p>
		{/each}
	{/snippet}
	{#snippet rating()}
		{#if !record.simulated}
			<SheetEffortRating
				current={record.sessionRpe}
				guess={detail.rpeGuess}
				save={(rpe) => application().then((app) => app.rateSessionEffort(record.id, rpe))}
			/>
		{/if}
	{/snippet}
	{#snippet links()}
		{#if connected && !record.simulated && !record.typed}
			<SheetDialog label={m.send_to_intervals}>
				<UploadToIntervals
					activityId={record.id}
					readConnection={async () => (await integrations()).connection()}
					readStatus={async (id) => (await integrations()).uploadStatus(id)}
					upload={async (id) => (await integrations()).upload(id)}
				/>
			</SheetDialog>
		{/if}
		{#if climbsApart.length}
			<SheetDialog label={m.climbs}>
				<SheetLinks label={m.climbs} links={climbsApart} />
			</SheetDialog>
		{/if}
		{#if record.trackId}
			<a class="pill" href={resolve('/tracks/[id]', { id: record.trackId })}>{m.open_gps_track}</a>
		{/if}
		<a
			class="pill"
			href="{resolve('/time-machine')}#bottles"
			onclick={() => (selectedSport.id = sportId(record.sport))}
		>
			{m.fitness_and_form}
		</a>
		{#if picture}
			<SheetDialog label={m.charts_and_tables} large>
				{#await import('./ActivityTables.svelte') then { default: ActivityTables }}
					<ActivityTables {detail} picture={picture!} />
				{:catch error}
					<p role="alert">{phrase(m.couldnt_load_charts(String(error)))}</p>
				{/await}
			</SheetDialog>
		{/if}
		<SheetDialog label={m.how_calculated}>
			<CalculationNotes {detail} />
			<p>{m.on_this_device_only}</p>
		</SheetDialog>
	{/snippet}
</MapSheet>

<Sheet title={m.delete_activity} bind:open={confirmingDelete}>
	<p>{m.delete_this_activity}</p>
	<p>{m.coach_recalculate}</p>
	{#if deleteFailure}<p role="alert">{phrase(deleteFailure)}</p>{/if}
	<div class="confirm">
		<button type="button" class="go danger" disabled={deleting} onclick={removeActivity}>
			{deleting ? m.deleting : m.delete_activity}
		</button>
		<button
			type="button"
			class="go quiet"
			disabled={deleting}
			onclick={() => (confirmingDelete = false)}
		>
			{m.keep_activity}
		</button>
	</div>
</Sheet>

<style>
	.confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1.5rem;
	}
	.danger {
		border: 2px solid var(--color-danger);
		background: var(--color-surface);
		color: var(--color-danger);
	}
</style>
