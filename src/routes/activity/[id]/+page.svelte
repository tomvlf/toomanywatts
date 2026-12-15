<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import { getSport, sportId } from '$lib/shared-kernel/sports';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	import { readSavedPowerEfforts } from '$lib/contexts/analysis/application/queries/saved-power-efforts';
	import type { ActivityNeighbour } from '$lib/contexts/analysis/application/queries/activity-detail';
	import SavedEffortFtpPreview from '$lib/contexts/coaching/ui/SavedEffortFtpPreview.svelte';
	import SessionEffortRating from '$lib/contexts/analysis/ui/SessionEffortRating.svelte';
	import ActivityStatsStrip from '$lib/contexts/analysis/ui/activity/ActivityStatsStrip.svelte';
	import PowerBandsTable from '$lib/contexts/analysis/ui/activity/PowerBandsTable.svelte';
	import CalculationNotes from '$lib/contexts/analysis/ui/activity/CalculationNotes.svelte';
	import { formatWhen } from '$lib/contexts/analysis/ui/activity/when';
	import LapsTable from '$lib/contexts/analysis/ui/activity/LapsTable.svelte';
	import type { LapStats } from '$lib/contexts/analysis/application/queries/activity-streams';
	import { ok, type Result } from '$lib/shared-kernel/types';
	import type { RideWorkout } from '$lib/activity';

	type Laps = Readonly<{
		workout: RideWorkout;
		stats: (LapStats | null)[] | null;
		statsError: string | null;
	}>;
	/**
	 * The workout a ride followed with its per-lap measurements. Riding supplies the laps and
	 * the per-second targets and steps; Analysis computes the averages in its worker. The
	 * ride adapter loads lazily, so pages without a workout never pull in cockpit code.
	 */
	async function loadLaps(recordingId: string): Promise<Result<Laps | null>> {
		const { readRideWorkout } = await import('$lib/activity');
		const found = await readRideWorkout(recordingId);
		if (!found.ok) return found;
		if (!found.value) return ok(null);
		const workout = found.value;
		const { record } = workout;
		if (!record.steps) return ok({ workout, stats: null, statsError: null });
		const opened = await (
			await application()
		).openActivityStreams(recordingId, { targetWatts: record.targetWatts, steps: record.steps });
		if (!opened.ok) return ok({ workout, stats: null, statsError: opened.error });
		if (!opened.value)
			return ok({ workout, stats: null, statsError: 'This ride has no stored samples.' });
		const laps = await opened.value.laps(record.laps.map((lap) => lap.index));
		return ok({
			workout,
			stats: laps.ok ? laps.value : null,
			statsError: laps.ok ? null : laps.error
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
		<h1>
			{detail.sport?.label ?? record.sport ?? 'Activity'}{record.recordedAt == null
				? ''
				: `, ${formatWhen(record.recordedAt)}`}{record.simulated ? ' (simulated)' : ''}
		</h1>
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
			{#await loadLaps(record.id) then laps}
				{#if !laps.ok}
					<p role="alert">{laps.error}</p>
				{:else if laps.value}
					{@const { workout, stats, statsError } = laps.value}
					<LapsTable
						name={workout.name}
						laps={workout.record.laps}
						steps={workout.steps}
						ftp={workout.record.ftp}
						stats={statsError ? (workout.record.laps.map(() => null) as null[]) : stats}
						problem={workout.problem}
					/>
					{#if statsError}<p role="alert">Couldn’t compute the step averages: {statsError}</p>{/if}
				{/if}
			{/await}
			{#if detail.sport?.unit === 'watts'}
				<PowerBandsTable
					bands={detail.powerBands}
					ftp={detail.notes?.ftp.value ?? null}
					analyzed={!!record.analysis}
				/>
			{/if}
			<ActivityMetrics {record} summary={false} />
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
		{/key}
		<nav class="more" aria-label="More about this activity">
			{#if record.trackId}
				<a href={resolve('/tracks/[id]', { id: record.trackId })}>View GPS track</a>
			{/if}
			<a href={resolve('/progress')} onclick={() => (selectedSport.id = sportId(record.sport))}>
				View progress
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
