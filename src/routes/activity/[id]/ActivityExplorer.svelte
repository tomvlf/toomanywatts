<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { outdoor } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
	import type { Track } from '$lib/contexts/outdoor/application/dto';
	import type {
		ActivityStreams,
		Distribution,
		RangeSummary,
		Timeline,
		TimelineChannel
	} from '$lib/contexts/analysis/application/queries/activity-streams';
	import {
		trackOnTimeline,
		type TrackOnTimeline
	} from '$lib/contexts/analysis/application/queries/track-timeline';
	import ActivityTimeline from '$lib/contexts/analysis/ui/activity/ActivityTimeline.svelte';
	import RangeStats from '$lib/contexts/analysis/ui/activity/RangeStats.svelte';
	import {
		CHANNELS,
		withChannel,
		withoutChannels
	} from '$lib/contexts/analysis/ui/activity/timeline-chart';
	import PowerDistribution from '$lib/contexts/analysis/ui/activity/PowerDistribution.svelte';
	import PowerHeartRate from '$lib/contexts/analysis/ui/activity/PowerHeartRate.svelte';
	import type { Result } from '$lib/shared-kernel/types';

	/**
	 * The timeline with what follows its crosshair: the selected span's summary and, for an
	 * activity with a GPS track, the elevation as a chart panel and a dot on the map. The
	 * map and its tiles load only here, and tiles only when the athlete opted in.
	 * One customize drawer (DESIGN.md rule 2) hides chart lines and adds the optional views;
	 * its choices last for this visit only and show as removable chips while active.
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
	const full = $derived(joined ? withChannel(line, 'elevation', joined.elevation) : line);

	let drawer = $state<HTMLDialogElement>();
	let hidden = $state.raw<ReadonlySet<TimelineChannel>>(new Set());
	type View = 'distribution' | 'heart';
	let views = $state.raw<ReadonlySet<View>>(new Set());
	const VIEWS: Readonly<Record<View, string>> = {
		distribution: 'Power distribution',
		heart: 'Heart rate against power'
	};
	/** Optional views this activity has data for. */
	const offered = $derived(
		(Object.keys(VIEWS) as View[]).filter((view) =>
			view === 'distribution' ? watts : watts && line.channels.includes('hr')
		)
	);
	const shown = $derived(withoutChannels(full, hidden));
	/** A new set with the item on or off; the state is replaced, never mutated. */
	const toggle = <T,>(set: ReadonlySet<T>, item: T, on: boolean): ReadonlySet<T> =>
		new Set(on ? [...set, item] : [...set].filter((other) => other !== item));
	/** Computed once per visit, on the first view that needs it. */
	let distribution = $state.raw<Promise<Result<Distribution | null>> | null>(null);
	$effect(() => {
		if (views.size && !distribution) distribution = streams.distribution();
	});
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

<div class="tools">
	<button type="button" aria-haspopup="dialog" onclick={() => drawer?.showModal()}>
		Customize{hidden.size + views.size ? ` (${hidden.size + views.size})` : ''}
	</button>
</div>
{#if hidden.size || views.size}
	<ul class="chips" aria-label="Active activity choices">
		{#each [...hidden] as channel (channel)}
			<li>
				<button type="button" onclick={() => (hidden = toggle(hidden, channel, false))}>
					Hidden: {CHANNELS[channel].label} ×
				</button>
			</li>
		{/each}
		{#each [...views] as view (view)}
			<li>
				<button type="button" onclick={() => (views = toggle(views, view, false))}>
					Showing: {VIEWS[view]} ×
				</button>
			</li>
		{/each}
	</ul>
{/if}
<dialog class="drawer" aria-labelledby="activity-drawer-heading" closedby="any" bind:this={drawer}>
	<form method="dialog" class="choices">
		<h2 id="activity-drawer-heading">Customize activity</h2>
		<fieldset>
			<legend>Chart lines</legend>
			{#each full.channels as channel (channel)}
				{@const only = !hidden.has(channel) && shown.channels.length === 1}
				<label>
					<input
						type="checkbox"
						checked={!hidden.has(channel)}
						disabled={only}
						onchange={(event) => (hidden = toggle(hidden, channel, !event.currentTarget.checked))}
					/>
					{CHANNELS[channel].label}{only ? ' (the chart keeps one line)' : ''}
				</label>
			{/each}
		</fieldset>
		{#if offered.length}
			<fieldset>
				<legend>More views</legend>
				{#each offered as view (view)}
					<label>
						<input
							type="checkbox"
							checked={views.has(view)}
							onchange={(event) => (views = toggle(views, view, event.currentTarget.checked))}
						/>
						{VIEWS[view]}
					</label>
				{/each}
			</fieldset>
		{/if}
		<div class="actions">
			{#if hidden.size || views.size}
				<button
					type="button"
					onclick={() => {
						hidden = new Set();
						views = new Set();
					}}
				>
					Reset
				</button>
			{/if}
			<button>Done</button>
		</div>
	</form>
</dialog>
<ActivityTimeline line={shown} oncursor={(index) => (cursor = index)} onselect={select} />
{#if range?.ok}
	<RangeStats range={range.value} {watts} />
{:else if range}
	<p role="alert">Couldn’t summarize the selection: {range.error}</p>
{/if}
{#if views.size && distribution}
	{#await distribution}
		<p role="status">Counting the seconds per power bin...</p>
	{:then result}
		{#if !result.ok}
			<p role="alert">Couldn’t compute the extra views: {result.error}</p>
		{:else if !result.value}
			<p>No power was recorded, so there is no distribution.</p>
		{:else}
			{#if views.has('distribution')}
				<PowerDistribution bins={result.value.bins} width={result.value.width} />
			{/if}
			{#if views.has('heart')}
				<PowerHeartRate
					points={result.value.points}
					pointSeconds={result.value.pointSeconds}
					bins={result.value.bins}
				/>
			{/if}
		{/if}
	{/await}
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

<style>
	.tools {
		display: flex;
		justify-content: end;
		margin-block: 0.5rem;
	}
	button {
		min-height: 48px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		list-style: none;
		margin: 0 0 1rem;
		padding: 0;
	}
	.chips button {
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		border: 1px solid var(--color-border-strong);
	}
	.drawer {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		margin: auto 0 0;
		padding: 1.25rem;
		border: 0;
		border-radius: 1rem 1rem 0 0;
	}
	.drawer::backdrop {
		background: var(--color-shadow);
	}
	.choices {
		display: grid;
		gap: 1rem;
	}
	fieldset {
		display: grid;
		gap: 0.25rem;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
	}
	legend {
		font-weight: 700;
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
	}
	input[type='checkbox'] {
		inline-size: 1.25rem;
		block-size: 1.25rem;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		justify-content: end;
	}
	@media (min-width: 720px) {
		.drawer {
			width: 22rem;
			max-height: none;
			height: 100%;
			margin: 0 0 0 auto;
			border-radius: 1rem 0 0 1rem;
		}
	}
</style>
