<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { outdoor } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import type {
		ActivityStreams,
		RangeSummary,
		Timeline
	} from '$lib/contexts/analysis/application/queries/activity-streams';
	import {
		trackOnTimeline,
		type TrackOnTimeline
	} from '$lib/contexts/analysis/application/queries/track-timeline';
	import ActivityTimeline from '$lib/contexts/analysis/ui/activity/ActivityTimeline.svelte';
	import RangeStats from '$lib/contexts/analysis/ui/activity/RangeStats.svelte';
	import { withChannel } from '$lib/contexts/analysis/ui/activity/timeline-chart';
	import type { Result } from '$lib/shared-kernel/types';

	/**
	 * The timeline with what follows its crosshair: the selected span's summary and, for an
	 * activity with a GPS track, the elevation as a chart panel and a dot on the map. The
	 * map and its tiles load only here, and tiles only when the athlete opted in.
	 */
	let {
		line,
		streams,
		trackId,
		watts
	}: {
		line: Timeline;
		streams: ActivityStreams;
		trackId: string | undefined;
		watts: boolean;
	} = $props();

	const tiles = basemapTiles();
	let track = $state.raw<Track | null>(null);
	let trackMissing = $state(false);
	let cursor = $state<number | null>(null);
	let range = $state.raw<Result<RangeSummary> | null>(null);
	let asked = 0;

	$effect(() => {
		const id = trackId;
		if (!id) return;
		let live = true;
		void (async () => {
			const found = await (await outdoor()).getTrack(id);
			if (!live) return;
			if (found) track = found;
			else trackMissing = true;
		})();
		return () => {
			live = false;
		};
	});

	const joined = $derived<TrackOnTimeline | null>(track ? trackOnTimeline(track, line) : null);
	const shown = $derived(joined ? withChannel(line, 'elevation', joined.elevation) : line);
	const path = $derived(
		track ? displayPath(track.segments.flatMap((segment) => segment.points)) : []
	);
	const position = $derived(cursor === null ? null : (joined?.positions[cursor] ?? null));

	async function select(span: { from: number; to: number } | null) {
		const request = ++asked;
		if (!span) {
			range = null;
			return;
		}
		const summary = await streams.range(span.from, span.to);
		// A newer selection may have answered first; keep only the latest.
		if (request === asked) range = summary;
	}
</script>

<ActivityTimeline line={shown} oncursor={(index) => (cursor = index)} onselect={select} />
{#if range?.ok}
	<RangeStats range={range.value} {watts} />
{:else if range}
	<p role="alert">Couldn’t summarize the selection: {range.error}</p>
{/if}
{#if trackId}
	<section aria-labelledby="map-heading">
		<h2 id="map-heading">Where</h2>
		{#if trackMissing}
			<p>The GPS track of this activity is no longer on this device.</p>
		{:else if track}
			{#await import('$lib/contexts/app-shell/ui/MapPane.svelte') then { default: MapPane }}
				<MapPane {path} {position} {tiles} label="Map of the activity; the dot follows the chart" />
			{:catch error}
				<p role="alert">Couldn’t load the map: {String(error)}</p>
			{/await}
		{:else}
			<p role="status">Reading the GPS track...</p>
		{/if}
	</section>
{/if}
