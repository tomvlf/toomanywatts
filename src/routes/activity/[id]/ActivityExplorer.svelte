<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import Sheet from '$lib/ui/Sheet.svelte';
	import type {
		ActivityStreams,
		Distribution,
		RangeSummary,
		Timeline,
		TimelineChannel
	} from '$lib/contexts/analysis/application/queries/activity-streams';
	import type { TrackOnTimeline } from '$lib/contexts/analysis/application/queries/track-timeline';
	import ActivityTimeline from '$lib/contexts/analysis/ui/activity/ActivityTimeline.svelte';
	import RangeStats from '$lib/contexts/analysis/ui/activity/RangeStats.svelte';
	import {
		channelOf,
		withChannel,
		withoutChannels
	} from '$lib/contexts/analysis/ui/activity/timeline-chart';
	import PowerDistribution from '$lib/contexts/analysis/ui/activity/PowerDistribution.svelte';
	import PowerHeartRate from '$lib/contexts/analysis/ui/activity/PowerHeartRate.svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	/**
	 * Every channel on one timeline, with the selected span's summary and, for an activity with
	 * a GPS track, the elevation as a chart panel. One customize drawer (DESIGN.md rule 2) hides
	 * chart lines and adds the optional views; its choices last for this visit only and show as
	 * removable chips while active.
	 */
	let {
		line,
		streams,
		joined,
		watts,
		strokes
	}: {
		/** The measurements over time. */
		line: Timeline;
		/** Asks the background worker for more numbers. */
		streams: ActivityStreams;
		/** The route on the same moments; null without a route. */
		joined: TrackOnTimeline | null;
		/** Whether this sport is measured in watts. */
		watts: boolean;
		/** Whether the cadence counts strokes, as in rowing. */
		strokes: boolean;
	} = $props();

	/** The averages of the chosen part. */
	let range = $state.raw<Result<RangeSummary> | null>(null);
	/** The number of the newest question; older answers are ignored. */
	let asked = 0;

	/** The measurements, with the height of the road added. */
	const full = $derived(joined ? withChannel(line, 'elevation', joined.elevation) : line);

	/** Whether the choices are open. */
	let customizing = $state(false);
	/** The lines that are hidden. */
	let hidden = $state.raw<ReadonlySet<TimelineChannel>>(new Set());
	/** The extra charts. */
	type View = 'distribution' | 'heart';
	/** The extra charts that are shown. */
	let views = $state.raw<ReadonlySet<View>>(new Set());
	const m = messages();
	/** The names of the extra charts. */
	const VIEWS: Readonly<Record<View, string>> = {
		distribution: m.power_distribution,
		heart: m.heart_rate_against_power
	};
	/** Optional views this activity has data for. */
	const offered = $derived(
		(Object.keys(VIEWS) as View[]).filter((view) =>
			view === 'distribution' ? watts : watts && line.channels.includes('hr')
		)
	);
	/** The measurements without the hidden lines. */
	const shown = $derived(withoutChannels(full, hidden));
	/** A new set with the item on or off; the state is replaced, never mutated. */
	const toggle = <T,>(set: ReadonlySet<T>, item: T, on: boolean): ReadonlySet<T> =>
		new Set(on ? [...set, item] : [...set].filter((other) => other !== item));
	/** Computed once per visit, on the first view that needs it. */
	let distribution = $state.raw<Promise<Result<Distribution | null>> | null>(null);
	$effect(() => {
		if (views.size && !distribution) distribution = streams.distribution();
	});
	/** Asks for the averages of a part. */
	async function select(span: { from: number; to: number } | null) {
		const request = ++asked;
		if (!span) {
			range = null;
			return;
		}
		const answer = await streams.ranges([span]);
		// A newer selection may have answered first; keep only the latest.
		if (request === asked) range = answer.ok ? { ok: true, value: answer.value[0] } : answer;
	}
</script>

<div class="tools">
	<button type="button" aria-haspopup="dialog" onclick={() => (customizing = true)}>
		{m.customize}{hidden.size + views.size ? ` (${hidden.size + views.size})` : ''}
	</button>
</div>
{#if hidden.size || views.size}
	<ul class="chips" aria-label={m.active_activity_choices}>
		{#each [...hidden] as channel (channel)}
			<li>
				<button type="button" onclick={() => (hidden = toggle(hidden, channel, false))}>
					{m.hidden_channel(channelOf(channel, strokes).label)}
				</button>
			</li>
		{/each}
		{#each [...views] as view (view)}
			<li>
				<button type="button" onclick={() => (views = toggle(views, view, false))}>
					{m.showing_view(VIEWS[view])}
				</button>
			</li>
		{/each}
	</ul>
{/if}
<Sheet title={m.customize_activity} bind:open={customizing}>
	<form method="dialog" class="choices">
		<fieldset>
			<legend>{m.chart_lines}</legend>
			{#each full.channels as channel (channel)}
				{const only = $derived(!hidden.has(channel) && shown.channels.length === 1)}
				<label>
					<input
						type="checkbox"
						checked={!hidden.has(channel)}
						disabled={only}
						onchange={(event) => (hidden = toggle(hidden, channel, !event.currentTarget.checked))}
					/>
					{channelOf(channel, strokes).label}
				</label>
			{/each}
		</fieldset>
		{#if offered.length}
			<fieldset>
				<legend>{m.more_views}</legend>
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
					{m.reset}
				</button>
			{/if}
			<button>{m.done}</button>
		</div>
	</form>
</Sheet>
<ActivityTimeline line={shown} onselect={select} {strokes} />
{#if range?.ok}
	<RangeStats range={range.value} {watts} {strokes} />
{:else if range}
	<p role="alert">{phrase(m.couldnt_summarize(range.error))}</p>
{/if}
{#if views.size && distribution}
	{#await distribution}
		<p role="status">{m.loading}</p>
	{:then result}
		{#if !result.ok}
			<p role="alert">{phrase(result.error)}</p>
		{:else if !result.value}
			<p>{m.no_power}</p>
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
</style>
