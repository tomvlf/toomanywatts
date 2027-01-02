<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import BackButton from '$lib/ui/BackButton.svelte';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
	import { readTrackTotals } from '$lib/contexts/outdoor/application/queries/track-totals';
	import { outdoor } from '$lib/composition';
	import { formatClock, reading } from '$lib/shared-kernel/units';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();
	const m = messages();

	/** The track; null while it is read. */
	let track = $state.raw<Track | null>(null);
	/** Why the track cannot be shown, in words. */
	let missing = $state('');
	/** True once the reader left the page. */
	let disposed = false;

	onMount(() => {
		void (async () => {
			const result = await (await outdoor()).getTrack(page.params.id ?? '');
			if (disposed) return;
			if (result) track = result;
			else missing = m.track_not_on_device;
		})().catch((reason) => (missing = String(reason)));
		return () => {
			disposed = true;
		};
	});

	/** The points of the line on the map. */
	let path = $derived.by(() => {
		if (!track) return [];
		return displayPath(track.segments.flatMap((segment) => segment.points));
	});
	/** Distance, climbing and time; null until the track is read. */
	let totals = $derived(track ? readTrackTotals(track) : null);
</script>

<BackButton href={resolve('/activities')} />
<h1 class="visually-hidden">{m.gps_track}</h1>
{#if missing}
	<p role="alert">{phrase(missing)}</p>
{:else if track}
	<p>
		{m.recorded_on_device(track.startedAt ? `, ${formatDateTime(track.startedAt)}` : '')}
	</p>
	{#if totals}
		<dl class="training-stats">
			<div>
				<dt>{m.stat_distance}</dt>
				<dd>{reading(Math.round(totals.distance / 100) / 10, 'km')}</dd>
			</div>
			<div>
				<dt>{m.stat_elevation_gain}</dt>
				<dd>{reading(totals.hasElevation ? Math.round(totals.elevationGain) : null, 'm')}</dd>
			</div>
			<div>
				<dt>{m.stat_moving_time}</dt>
				<dd>{formatClock(totals.movingTime / 1000)}</dd>
			</div>
		</dl>
	{/if}
	<MapPane {path} {tiles} label={m.map_of_track} />
{:else}
	<p role="status">{m.loading_track}</p>
{/if}
