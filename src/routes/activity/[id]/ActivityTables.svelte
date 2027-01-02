<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	import {
		CURVE_WINDOW_DAYS,
		EARLIER_RIDES,
		type ActivityDetailDto
	} from '$lib/contexts/analysis/application/queries/activity-detail';
	import { readSavedPowerEfforts } from '$lib/contexts/analysis/application/queries/saved-power-efforts';
	import CurveComparison from '$lib/contexts/analysis/ui/activity/CurveComparison.svelte';
	import EarlierRides from '$lib/contexts/analysis/ui/activity/EarlierRides.svelte';
	import LapsTable from '$lib/contexts/analysis/ui/activity/LapsTable.svelte';
	import PowerBandsTable from '$lib/contexts/analysis/ui/activity/PowerBandsTable.svelte';
	import SplitsTable from '$lib/contexts/analysis/ui/activity/SplitsTable.svelte';
	import { countsStrokes, paceOver } from '$lib/contexts/analysis/ui/activity/sheet-format';
	import { zoneTables } from '$lib/contexts/analysis/application/queries/zones';
	import { formatDate } from '$lib/shared-kernel/format';
	import SavedEffortFtpPreview from '$lib/contexts/coaching/ui/SavedEffortFtpPreview.svelte';
	import ActivityExplorer from './ActivityExplorer.svelte';
	import type { ActivityPicture } from './load-activity';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	/**
	 * The long form behind the sheet: every channel on one timeline and a sortable table for
	 * each chart (DESIGN.md rule 6). Loaded when it is opened.
	 */
	let { detail, picture }: { detail: ActivityDetailDto; picture: ActivityPicture } = $props();
	const m = messages();

	/** The activity as it is stored. */
	const record = $derived(detail.recording);
	/** Whether this sport is measured in watts. */
	const watts = $derived(detail.sport?.unit === 'watts');
	/** Whether power zones exist for this sport. */
	const leveled = $derived(!!detail.sport && zoneTables(detail.sport.id).power);
	/** Whether the cadence counts strokes, as in rowing. */
	const strokes = $derived(countsStrokes(paceOver(detail.sport)));
	/** The FTP that was used, in watts; null when unknown. */
	const ftp = $derived(detail.notes?.ftp.value ?? null);
	/** The best power for each length of time. */
	const efforts = $derived(readSavedPowerEfforts(record));
	/** The last ride of the same workout; null when there is none. */
	const previous = $derived(picture.earlier?.previous ?? null);
	/** The activity in equal pieces; null when it followed a workout. */
	const splits = $derived(
		picture.streams && picture.timeline && !picture.workout ? picture.streams.splits() : null
	);
</script>

{#if picture.streams && picture.timeline}
	<ActivityExplorer
		line={picture.timeline}
		streams={picture.streams}
		joined={picture.joined}
		{watts}
		{strokes}
	/>
{/if}
{#if picture.workout}
	<LapsTable
		name={picture.workout.name}
		laps={picture.workout.record.laps}
		steps={picture.workout.steps}
		ftp={picture.workout.record.ftp}
		stats={picture.lapStats}
		problem={picture.workout.problem}
		previous={previous && { ...previous, when: formatDate(previous.recordedAt) }}
		{strokes}
	/>
	{#if picture.earlier}
		<EarlierRides
			rides={picture.earlier.rides}
			current={{ activeSeconds: detail.activeSeconds, tss: record.tss ?? null }}
			limit={EARLIER_RIDES}
		/>
	{/if}
{/if}
{#await splits then result}
	{#if result?.ok && result.value.rows.length}
		<SplitsTable length={result.value.length} rows={result.value.rows} power={watts} {strokes} />
	{:else if result && !result.ok}
		<p role="alert">{phrase(m.couldnt_compute_splits(result.error))}</p>
	{/if}
{/await}
{#if leveled}
	<!-- Seven zones from the samples when they exist; the four stored bands otherwise. -->
	<PowerBandsTable
		bands={picture.measured?.zones ?? detail.powerBands}
		{ftp}
		analyzed={!!record.analysis}
	/>
{/if}
<ActivityMetrics {record} summary={false} />
{#if watts && detail.curve}
	<CurveComparison rows={detail.curve} days={CURVE_WINDOW_DAYS} />
{/if}
{#if efforts}
	<SavedEffortFtpPreview {efforts} />
{/if}
