<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { application, bus, outdoor } from '$lib/composition';
	import { readTrackProfile } from '../application/queries/track-profile';
	import type { SegmentSummary, StoredClimb } from '../application/dto';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import ClimbProfile from './climbs/ClimbProfile.svelte';
	import ClimbsTable from './climbs/ClimbsTable.svelte';
	import ClimbsMap from './climbs/ClimbsMap.svelte';
	import SegmentList from './climbs/SegmentList.svelte';
	import { km, metres, percent } from './climbs/palette';
	import { climbStats } from './climbs/stats';

	/**
	 * The climbs page: one saved track's grade-coloured profile, its detected climbs in a
	 * sortable table and on the offline map, recurring segments with local history, and a
	 * CSV export. Terrain comes from the background analysis; this page only reads stored
	 * results and says when analysis is still running, then reloads once it finishes. The
	 * route passes opt-in map tiles; without them the map stays the offline grid.
	 */
	let { tiles = null }: { tiles?: TileLayerDto | null } = $props();
	let tracks = $state<Track[]>([]);
	let climbs = $state<StoredClimb[]>([]);
	let segments = $state<SegmentSummary[]>([]);
	let selectedId = $state('');
	let error = $state('');
	let status = $state('Loading climbs...');
	let exporting = $state(false);
	/** Background jobs still waiting, so a short list is not mistaken for complete. */
	let pendingAnalysis = $state(0);

	let selected = $derived(tracks.find((track) => track.id === selectedId) ?? null);
	let selectedClimbs = $derived(climbs.filter((climb) => climb.trackId === selectedId));
	let profile = $derived(selected ? readTrackProfile(selected, selectedClimbs) : null);
	let stats = $derived(climbStats(selectedClimbs));
	let hasAltitude = $derived(
		selected ? selected.segments.some((s) => s.points.some((p) => p.elevation != null)) : false
	);

	async function load() {
		status = 'Loading climbs...';
		error = '';
		try {
			const app = await application();
			const saved = (await (await outdoor()).listTracks())
				.filter((track) => track.status === 'saved')
				.sort((a, b) => b.startedAt - a.startedAt);
			const queued = await app.analysisStatus();
			pendingAnalysis = queued.ok ? queued.value.pending : 0;
			const allClimbs = await app.readClimbs();
			const allSegments = await app.readSegments();
			if (!allClimbs.ok) error = allClimbs.error;
			if (!allSegments.ok) error = allSegments.error;
			tracks = saved;
			climbs = allClimbs.ok ? allClimbs.value : [];
			segments = allSegments.ok ? allSegments.value : [];
			const withClimbs = saved.filter((track) => climbs.some((c) => c.trackId === track.id));
			selectedId = (withClimbs[0] ?? saved[0])?.id ?? '';
		} catch (cause) {
			error = `Cannot load climbs: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	/** The full local ride ledger of one segment, for the detail list. */
	async function segmentHistory(id: string) {
		const app = await application();
		const result = await app.readSegmentHistory(id);
		return result.ok
			? { ok: true as const, rides: result.value.rides }
			: { ok: false as const, error: result.error };
	}

	/** Save every stored climb as a local CSV file; a cancelled picker is not a failure. */
	async function exportCsv() {
		if (exporting) return;
		exporting = true;
		error = '';
		try {
			const app = await application();
			const csv = await app.exportClimbsCsv();
			if (!csv.ok) {
				error = csv.error;
				return;
			}
			const { fileSave } = await import('browser-fs-access');
			await fileSave(new Blob([csv.value], { type: 'text/csv' }), {
				fileName: 'climbs.csv',
				extensions: ['.csv']
			});
		} catch (cause) {
			if (!(cause instanceof DOMException && cause.name === 'AbortError'))
				error = `Cannot export climbs: ${String(cause)}`;
		} finally {
			exporting = false;
		}
	}

	onMount(() => {
		void load();
		// Reload once a background run finishes, so new climbs appear without a revisit.
		return bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		});
	});
</script>

<h1>Climbs</h1>
{#if status}<p role="status">{status}</p>{/if}
{#if pendingAnalysis && !status}
	<p role="status">
		Analyzing {pendingAnalysis}
		{pendingAnalysis === 1 ? 'activity' : 'activities'} in the background. Climbs and segments appear
		here when it finishes.
	</p>
{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if tracks.length === 0 && !status}
	<p>No saved tracks yet. Record an outdoor ride to see its climbs here.</p>
{:else if selected}
	<label>
		Track
		<select bind:value={selectedId}>
			{#each tracks as track (track.id)}
				<option value={track.id}>
					{new Date(track.startedAt).toLocaleString()}
				</option>
			{/each}
		</select>
	</label>
	{#if !hasAltitude}
		<p role="note">
			This track has no altitude. Climbs need the track's own measurements; none are invented.
		</p>
	{:else}
		<!-- Stats strip first (DESIGN.md rule 1); a value no climb measured stays `--`. -->
		<dl class="training-stats" aria-label="Climbs on this track">
			<div>
				<dt>Climbs</dt>
				<dd>{stats.count}</dd>
			</div>
			<div>
				<dt>Total rise</dt>
				<dd>{metres(stats.riseM)}</dd>
			</div>
			<div>
				<dt>Longest</dt>
				<dd>{stats.longestM === null ? '--' : km(stats.longestM)}</dd>
			</div>
			<div>
				<dt>Steepest 100 m</dt>
				<dd>{stats.steepestGrade === null ? '--' : percent(stats.steepestGrade)}</dd>
			</div>
			<div>
				<dt>Hardest</dt>
				<dd>{stats.hardest ?? '--'}</dd>
			</div>
		</dl>
		{#if profile && profile.runs.length}
			<ClimbProfile {profile} label="Elevation profile of the selected track" />
		{:else}
			<p role="note">No measured altitude to draw a profile from.</p>
		{/if}
		{#if selectedClimbs.length}
			<ClimbsTable climbs={selectedClimbs} {profile} />
			<ClimbsMap climbs={selectedClimbs} {tiles} />
		{:else}
			<p>No climbs detected on this track: none rose 30 m over 300 m at 3% or more.</p>
		{/if}
	{/if}
	<SegmentList {segments} history={segmentHistory} />
	<div class="training-fields">
		<button onclick={exportCsv} disabled={exporting || climbs.length === 0}>
			Export all climbs as CSV
		</button>
	</div>
{:else if !status}
	<p>No saved tracks yet. Record an outdoor ride to see its climbs here.</p>
{/if}
