<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application, integrations, selectedSport } from '$lib/composition';
	import UploadToIntervals from '$lib/contexts/integrations/ui/UploadToIntervals.svelte';
	import { getSport, sportId } from '$lib/shared-kernel/sports';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	import { readSavedPowerEfforts } from '$lib/contexts/analysis/application/queries/saved-power-efforts';
	import {
		CURVE_WINDOW_DAYS,
		EARLIER_RIDES,
		type ActivityNeighbour
	} from '$lib/contexts/analysis/application/queries/activity-detail';
	import CurveComparison from '$lib/contexts/analysis/ui/activity/CurveComparison.svelte';
	import SavedEffortFtpPreview from '$lib/contexts/coaching/ui/SavedEffortFtpPreview.svelte';
	import SessionEffortRating from '$lib/contexts/analysis/ui/SessionEffortRating.svelte';
	import ActivityStatsStrip from '$lib/contexts/analysis/ui/activity/ActivityStatsStrip.svelte';
	import PowerBandsTable from '$lib/contexts/analysis/ui/activity/PowerBandsTable.svelte';
	import CalculationNotes from '$lib/contexts/analysis/ui/activity/CalculationNotes.svelte';
	import { formatWhen } from '$lib/contexts/analysis/ui/activity/when';
	import LapsTable from '$lib/contexts/analysis/ui/activity/LapsTable.svelte';
	import ActivityExplorer from './ActivityExplorer.svelte';
	import MeasuredStats from '$lib/contexts/analysis/ui/activity/MeasuredStats.svelte';
	import SplitsTable from '$lib/contexts/analysis/ui/activity/SplitsTable.svelte';
	import EarlierRides from '$lib/contexts/analysis/ui/activity/EarlierRides.svelte';
	import { formatDay } from '$lib/contexts/analysis/ui/activity/when';
	import type {
		ActivityStreams,
		LapStats,
		MeasuredSummary,
		Split,
		Timeline
	} from '$lib/contexts/analysis/application/queries/activity-streams';
	import { ok, type Result } from '$lib/shared-kernel/types';
	import type { EarlierWorkoutRides, RideWorkout } from '$lib/activity';

	type Streams = Readonly<{
		/** The workout the ride followed, if any. */
		workout: RideWorkout | null;
		/** Null when the ride was saved before per-sample steps were kept. */
		lapStats: (LapStats | null)[] | null;
		lapError: string | null;
		/** Null for a summary-only import without stored samples. */
		timeline: Result<Timeline> | null;
		/** Only for activities that did not follow a workout. */
		splits: Result<{ length: number; rows: Split[] }> | null;
		/** Null without stored samples. */
		measured: Result<MeasuredSummary> | null;
		/** The opened samples, for later requests such as a selected span. */
		streams: ActivityStreams | null;
		/** Earlier rides of the same workout; null when the ride followed none. */
		earlier: Result<EarlierWorkoutRides> | null;
	}>;
	/**
	 * Everything the page draws from the samples, opened once per activity. Riding supplies
	 * the workout laps and per-second targets and steps; Analysis computes in its worker. The
	 * ride adapter loads lazily, so the page never pulls in cockpit code up front.
	 */
	async function loadStreams(recordingId: string, ftp: number | null): Promise<Result<Streams>> {
		const { readRideWorkout, readEarlierWorkoutRides } = await import('$lib/activity');
		const found = await readRideWorkout(recordingId);
		if (!found.ok) return found;
		const workout = found.value;
		const record = workout?.record;
		const opened = await (
			await application()
		).openActivityStreams(
			recordingId,
			record && { targetWatts: record.targetWatts, ...(record.steps && { steps: record.steps }) }
		);
		// Read after this ride's own samples: its worker requests then reload this ride.
		const earlier = () =>
			workout ? readEarlierWorkoutRides(recordingId, workout.record.workoutId) : null;
		if (!opened.ok) {
			const failed = { ok: false as const, error: opened.error };
			return ok({
				earlier: await earlier(),
				workout,
				lapStats: null,
				lapError: opened.error,
				timeline: failed,
				splits: null,
				measured: failed,
				streams: null
			});
		}
		const streams = opened.value;
		const timeline = streams ? await streams.timeline() : null;
		const splits = streams && !workout ? await streams.splits() : null;
		const measured = streams ? await streams.measured(ftp) : null;
		let lapStats: (LapStats | null)[] | null = null;
		let lapError: string | null = null;
		if (record?.steps) {
			const laps = streams
				? await streams.laps(record.laps.map((lap) => lap.index))
				: { ok: false as const, error: 'This ride has no stored samples.' };
			if (laps.ok) lapStats = laps.value;
			else lapError = laps.error;
		}
		return ok({
			workout,
			lapStats,
			lapError,
			timeline,
			splits,
			measured,
			streams,
			earlier: await earlier()
		});
	}
	// The route carries the recording key only. Retrieve metrics locally, including on a direct visit.
	let id = $derived(page.params.id ?? '');
	// Read id synchronously so Older/Newer links, which stay on this route, load the new activity.
	let loading = $derived.by(() => {
		const current = id;
		return application().then((app) => app.activityDetail(current));
	});

	const sportLabel = (sport: string) => {
		const found = getSport(sportId(sport));
		return found.ok ? found.value.label : sport;
	};
	const neighbourLabel = (neighbour: ActivityNeighbour) =>
		`${sportLabel(neighbour.sport)}, ${formatWhen(neighbour.recordedAt)}`;
</script>

{#await loading}
	<h1>Activity</h1>
	<p>Opening activity...</p>
{:then result}
	{#if result.ok}
		{@const detail = result.value}
		{@const record = detail.recording}
		{@const efforts = readSavedPowerEfforts(record)}
		{@const watts = detail.sport?.unit === 'watts'}
		{@const ftp = detail.notes?.ftp.value ?? null}
		<h1>
			{detail.sport?.label ?? record.sport ?? 'Activity'}{record.recordedAt == null
				? ''
				: `, ${formatWhen(record.recordedAt)}`}{record.simulated ? ' (simulated)' : ''}
		</h1>
		{#await import('$lib/activity').then((mod) => mod.readRideCourse(record.id)) then course}
			{#if course.ok && course.value}<p class="course">
					Indoor on {record.name ?? (course.value.kind === 'route' ? 'a route' : 'a climb')}
				</p>{:else if !course.ok}<p role="alert">{course.error}</p>{/if}
		{/await}
		<!-- DESIGN.md rule 7: say where the activity lives, plainly, where it is shown. -->
		<p class="local">Saved on this device only. Nothing leaves it unless you choose an upload.</p>
		{#if detail.older || detail.newer}
			<nav class="walk" aria-label="Other activities">
				{#if detail.older}
					<a href={resolve('/activity/[id]', { id: detail.older.id })} rel="prev">
						<span aria-hidden="true">←</span> Older: {neighbourLabel(detail.older)}
					</a>
				{/if}
				{#if detail.newer}
					<a href={resolve('/activity/[id]', { id: detail.newer.id })} rel="next">
						Newer: {neighbourLabel(detail.newer)} <span aria-hidden="true">→</span>
					</a>
				{/if}
			</nav>
		{/if}
		{#key record.id}
			{#if !record.analysis}
				{#await application().then((app) => app.analysisJob('performance', record.id)) then job}
					{#if job.ok && job.value?.state === 'failed'}
						<p role="alert">
							Couldn’t analyze this activity: {job.value.lastError ?? 'no reason recorded'}. Retry
							it in <a href={resolve('/settings')}>Settings</a>.
						</p>
					{:else if job.ok && job.value?.state !== 'done'}
						<p role="status">
							Analysis pending. Metrics without a value show -- until the background analysis
							reaches this activity.
						</p>
					{/if}
				{/await}
			{/if}
			<ActivityStatsStrip {detail} />
			{#await loadStreams(record.id, ftp)}
				<p role="status">Reading the recorded samples...</p>
			{:then loaded}
				{#if !loaded.ok}
					<p role="alert">{loaded.error}</p>
					{#if watts}
						<PowerBandsTable bands={detail.powerBands} {ftp} analyzed={!!record.analysis} />
					{/if}
				{:else}
					{@const { workout, lapStats, lapError, timeline, splits, measured, streams, earlier } =
						loaded.value}
					{@const previous = earlier?.ok ? earlier.value.previous : null}
					{#if timeline?.ok && timeline.value.x.length && streams}
						<ActivityExplorer line={timeline.value} {streams} trackId={record.trackId} {watts} />
					{:else if timeline && !timeline.ok}
						<p role="alert">Couldn’t draw the activity: {timeline.error}</p>
					{:else}
						<p>This activity has no stored samples, so there is no chart or split table.</p>
					{/if}
					{#if measured?.ok}
						<MeasuredStats measured={measured.value} {watts} />
					{:else if measured}
						<p role="alert">Couldn’t summarize the samples: {measured.error}</p>
					{/if}
					{#if workout}
						<LapsTable
							name={workout.name}
							laps={workout.record.laps}
							steps={workout.steps}
							ftp={workout.record.ftp}
							stats={lapError ? (workout.record.laps.map(() => null) as null[]) : lapStats}
							problem={workout.problem}
							previous={previous && { ...previous, when: formatDay(previous.recordedAt) }}
						/>
						{#if lapError}<p role="alert">Couldn’t compute the step averages: {lapError}</p>{/if}
						{#if earlier?.ok}
							<EarlierRides
								rides={earlier.value.rides}
								current={{ activeSeconds: detail.activeSeconds, tss: record.tss ?? null }}
								limit={EARLIER_RIDES}
							/>
						{:else if earlier}
							<p role="alert">Couldn’t read the earlier rides of this workout: {earlier.error}</p>
						{/if}
					{:else if splits?.ok && splits.value.rows.length}
						<SplitsTable length={splits.value.length} rows={splits.value.rows} power={watts} />
					{:else if splits && !splits.ok}
						<p role="alert">Couldn’t compute the splits: {splits.error}</p>
					{/if}
					{#if watts}
						<!-- Seven zones from the samples when they exist; the four stored bands otherwise. -->
						<PowerBandsTable
							bands={(measured?.ok && measured.value.zones) || detail.powerBands}
							{ftp}
							analyzed={!!record.analysis}
						/>
					{/if}
				{/if}
			{/await}
			<ActivityMetrics {record} summary={false} />
			{#if watts && detail.curve}
				<CurveComparison rows={detail.curve} days={CURVE_WINDOW_DAYS} />
			{/if}
			{#if !record.simulated}
				<SessionEffortRating
					current={record.sessionRpe}
					save={(rpe) => application().then((app) => app.rateSessionEffort(record.id, rpe))}
				/>
			{/if}
			{#if efforts}
				<SavedEffortFtpPreview {efforts} />
			{/if}
			<CalculationNotes {detail} />
			{#if !record.simulated}
				<UploadToIntervals
					activityId={record.id}
					readConnection={async () => (await integrations()).connection()}
					readStatus={async (id) => (await integrations()).uploadStatus(id)}
					upload={async (id) => (await integrations()).upload(id)}
				/>
			{/if}
		{/key}
		<nav class="more" aria-label="More about this activity">
			{#if record.trackId}
				<a href={resolve('/tracks/[id]', { id: record.trackId })}>View GPS track</a>
			{/if}
			<a href={resolve('/athlete')} onclick={() => (selectedSport.id = sportId(record.sport))}>
				View fitness and form
			</a>
		</nav>
	{:else}
		<h1>Activity</h1>
		<p role="alert">{result.error}</p>
	{/if}
{:catch error}
	<h1>Activity</h1>
	<p role="alert">{String(error)}</p>
{/await}

<style>
	.local {
		color: var(--color-muted);
		margin-top: 0;
	}
	.walk,
	.more {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
		margin-block: 0.75rem 1.25rem;
	}
	.walk a,
	.more a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.more {
		justify-content: flex-start;
	}
</style>
