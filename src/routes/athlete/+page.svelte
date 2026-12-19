<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import PerformanceChart from '$lib/contexts/app-shell/ui/PerformanceChart.svelte';
	import FormGauges from '$lib/contexts/analysis/ui/FormGauges.svelte';
	import {
		combinedSource,
		formGauges,
		PMC_RANGES,
		pmcWindow,
		type PmcRange
	} from '$lib/contexts/analysis/ui/form-gauges';
	import { latestForm, type PmcSeries } from '$lib/contexts/analysis/application/queries/progress';
	import ThresholdHistory from '$lib/contexts/analysis/ui/ThresholdHistory.svelte';
	import ThresholdSummary from '$lib/contexts/analysis/ui/ThresholdSummary.svelte';
	import TrainingZones from '$lib/contexts/analysis/ui/TrainingZones.svelte';
	import type {
		EstimatedPaceInput,
		ThresholdEntryInput,
		ThresholdSuggestion
	} from '$lib/contexts/analysis/application/dto';
	import { getSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { ID } from '$lib/shared-kernel/types';

	const sports = Object.values(SPORTS);
	/**
	 * One sport drives the whole page: the form, the strip, the zones and the history. It starts
	 * on the sport handed over by an activity page, like the other analysis pages.
	 */
	let sport = $state<SportId>(selectedSport.id);
	/** The chart's range; the gauges always show the newest day. */
	let range = $state<PmcRange>('3m');
	const today = Math.floor(Date.now() / 86_400_000);
	const rangeName = (id: PmcRange) => PMC_RANGES.find((option) => option.id === id)!.name;
	/** Ask Analysis for the sport's load series on each sport selection, not on a range change. */
	async function progress(id: SportId) {
		return (await application()).progress(id);
	}
	/**
	 * Fitness, fatigue and form for the chosen sport only, or for every sport's load added up:
	 * fatigue from a ride carries into the next run. Thresholds and zones stay per sport.
	 */
	let scope = $state<'sport' | 'all'>('sport');
	// Coach links here with `?load=all`: it shows the all-sports numbers. Read after load,
	// because the prerendered page has no query string.
	onMount(() => {
		if (new URLSearchParams(location.search).get('load') === 'all') scope = 'all';
	});
	const label = (id: SportId) => {
		const found = getSport(id);
		return found.ok ? found.value.label : id;
	};
	/** What the gauges and the chart show: a message instead when there is no series. */
	type FormView =
		| { ok: false; error: string }
		| { ok: true; message: string }
		| { ok: true; series: PmcSeries[]; source: (method: string) => string };
	async function formView(id: SportId, all: boolean): Promise<FormView> {
		if (all) {
			const result = await (await application()).combinedProgress();
			if (!result.ok) return result;
			const { sports, methods, pmc } = result.value;
			if (!pmc.length)
				return {
					ok: true,
					message:
						'No activity has a load score yet. Load needs a threshold in effect on the activity’s date: set your thresholds below.'
				};
			return { ok: true, series: pmc, source: () => combinedSource(sports, methods, label) };
		}
		const result = await progress(id);
		if (!result.ok) return result;
		const chosen = getSport(id);
		if (!chosen.ok) return chosen;
		if (!chosen.value.metrics.includes('load'))
			return {
				ok: true,
				message: `${chosen.value.label} activities have no training load, so there is no trend to show.`
			};
		if (!result.value.records.length)
			return {
				ok: true,
				message: `No ${chosen.value.label.toLowerCase()} activities yet. Record or import one to see a trend, or choose All sports.`
			};
		const series = result.value.pmc.filter((entry) => entry.days.length);
		if (!series.length)
			return {
				ok: true,
				message:
					'None of these activities has a load score yet. Load needs a threshold in effect on the activity’s date: set your thresholds below.'
			};
		return { ok: true, series, source: (method) => method };
	}
	/** One read per sport or scope, shared by the gauges and the chart. */
	let load = $derived(formView(sport, scope === 'all'));
	const dayLabel = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
	let history = $state<ReturnType<typeof ThresholdHistory>>();

	/** Thresholds are dated here only; the cockpit's per-session values never edit them. */
	const thresholds = {
		today: new Date().toISOString().slice(0, 10),
		history: async (id: string) => (await application()).readThresholdHistory(id),
		record: async (input: ThresholdEntryInput) => (await application()).recordThresholdEntry(input),
		remove: async (id: ID) => (await application()).removeThresholdEntry(id),
		preview: async (input: ThresholdEntryInput) =>
			(await application()).previewThresholdEntry(input),
		estimatePace: async (id: string) => (await application()).readPaceEstimates(id),
		recordPace: async (input: EstimatedPaceInput) =>
			(await application()).recordEstimatedPace(input)
	};

	const use = (suggestion: ThresholdSuggestion) => history?.fill(suggestion);
</script>

<header class="head">
	<h1>Athlete</h1>
	<fieldset class="switch">
		<legend class="visually-hidden">Sport</legend>
		{#each sports as option (option.id)}
			<label>
				<input type="radio" name="athlete-sport" value={option.id} bind:group={sport} />
				<span>{option.label}</span>
			</label>
		{/each}
	</fieldset>
</header>
<p class="lede">
	Your fitness, fatigue and form, your thresholds today, the training zones they give and how they
	changed. The coach works from the load they produce.
</p>

<!-- Today first: the three gauges. The chart over time follows the thresholds below. -->
<section class="form" aria-labelledby="form-heading">
	<div class="form-head">
		<h2 id="form-heading">Fitness, fatigue and form</h2>
		{@render scopeSwitch()}
	</div>
	{#await load}<p role="status">Reading your load history...</p>
	{:then view}
		{#if !view.ok}<p role="alert">{view.error}</p>
		{:else if 'message' in view}<p>{view.message}</p>
		{:else}
			{@const latest = latestForm(sport, view.series)}
			{@const current = view.series.find((entry) => entry.method === latest?.method)}
			{#if current && latest}
				<FormGauges {...formGauges(current.days)} />
				<p class="as-of">
					Estimated from {view.source(latest.method)} up to {dayLabel(latest.day)}. Estimates, not
					medical advice.
				</p>
			{/if}
		{/if}
	{:catch error}<p role="alert">{String(error)}</p>{/await}
</section>

{#snippet scopeSwitch()}
	<fieldset class="switch scope">
		<legend class="visually-hidden">Which load</legend>
		<label>
			<input type="radio" name="form-scope" value="sport" bind:group={scope} />
			<span>This sport</span>
		</label>
		<label>
			<input type="radio" name="form-scope" value="all" bind:group={scope} />
			<span>All sports</span>
		</label>
	</fieldset>
{/snippet}

<ThresholdSummary
	{sport}
	overview={async (id) => (await application()).readThresholdOverview(id)}
	{use}
/>
<TrainingZones {sport} zones={async (id) => (await application()).readCurrentZones(id)} />
<ThresholdHistory bind:this={history} {sport} {...thresholds} />

<!-- The same load history over time, in a range the athlete picks; shown once there is load. -->
{#await load then view}
	{#if view.ok && 'series' in view}
		{@const shown = pmcWindow(view.series, range, today)}
		{#if view.series.length}
			<section class="form" aria-labelledby="pmc-heading">
				<div class="form-head">
					<h2 id="pmc-heading">
						Fitness, fatigue and form over time (PMC){scope === 'all' ? ', all sports' : ''}
					</h2>
					<fieldset class="switch range">
						<legend class="visually-hidden">Time range</legend>
						{#each PMC_RANGES as option (option.id)}
							<label>
								<input type="radio" name="pmc-range" value={option.id} bind:group={range} />
								<span>{option.label}</span>
							</label>
						{/each}
					</fieldset>
				</div>
				<p class="as-of">
					Fitness (CTL), fatigue (ATL) and form (TSB) are estimates{scope === 'all'
						? ` from ${view.source('')} added up per day`
						: ''}. Missing days restart the series.
				</p>
				{#if !shown.length}
					<p>No load in the last {rangeName(range)}. Choose a longer range.</p>
				{:else}
					{#each shown as entry (entry.method)}
						{@const days = entry.days}
						{#if shown.length > 1}<h3>{entry.method}</h3>{/if}
						<PerformanceChart
							time
							labels={['CTL', 'ATL', 'TSB']}
							table="{scope === 'all'
								? 'All sports'
								: entry.method} fitness (CTL), fatigue (ATL) and form (TSB) by day"
							data={[
								days.map((d) => d.day * 86400),
								days.map((d) => d.ctl),
								days.map((d) => d.atl),
								days.map((d) => d.tsb)
							]}
						/>
					{/each}
				{/if}
			</section>
		{/if}
	{/if}
{/await}

<details class="how">
	<summary>How these are calculated</summary>
	<h2>Fitness, fatigue and form</h2>
	<p>
		Fitness (CTL) and fatigue (ATL) are the 42- and 7-day weighted averages of your daily load,
		after the performance management chart of Coggan and Allen; form (TSB) is fitness minus fatigue.
		The gauges show the newest day. Fitness reads as building, steady or declining from its change
		over 7 days, and as building fast above 8 a week, a ramp coaches commonly stay under. Form is
		placed by its share of fitness, in the bands Intervals.icu uses: high risk under −30%, optimal
		training to −10%, a grey zone to +5%, fresh to +20% and transition above. Fatigue is placed by
		its ratio to fitness: recovered under 0.8, balanced to 1.3, high to 1.5 and very high above
		(Gabbett). Both need a fitness of at least 5; before that a share of it says nothing yet. These
		are estimates from your load, not a readiness score and not medical advice.
	</p>
	<p>
		“This sport” shows the chosen sport, one series per load method. “All sports” adds up each day’s
		load from every sport and method, because fatigue from a ride carries into the next run. The
		methods share one scale (100 an hour at threshold) but measure differently, so the sum is a
		rougher estimate and the page names what it added. An activity without a load score leaves its
		day unknown in both.
	</p>
	<h2>Zones</h2>
	<p>
		Zones come from the thresholds in effect today, after Joe Friel’s seven-zone tables for heart
		rate and pace and Andrew Coggan’s seven power levels. They describe your thresholds; they are
		not a target and not medical advice. The colours match the zone bands of the workout profiles.
		The tables were written for cycling and running; a sport without its own table shows no zones
		rather than borrowing another sport’s.
	</p>
	<h2>Load</h2>
	<p>
		Training load and zone minutes use the thresholds in effect on each activity’s date. An activity
		older than your first entry gets no load score. Saving or removing an entry recalculates the
		load of that sport’s activities from its date on, in the background; activities recorded with
		thresholds typed in the cockpit keep those.
	</p>
	<h2>Estimates</h2>
	<p>
		FTP is estimated from your rides as 95% of the best 20-minute power (Allen and Coggan). Before
		your first typed FTP, each month gets the estimate from the 90 days up to its end. After that,
		and after every ride, an estimate only replaces the FTP in effect when it is higher. Estimated
		values are marked; a value you type on the same date replaces it.
	</p>
	<p>
		Threshold pace can be estimated from critical speed, fitted to your best 5-, 10- and 20-minute
		paces of the last 90 days (Jones and Vanhatalo), or from a run you choose as a 30-minute test. A
		pace estimate is saved only when you choose it.
	</p>
	<p>
		A threshold set more than 90 days ago is marked, because no effort an estimate could use is
		older than that. Choosing “Use” on a suggestion only fills in the form; you see what saving
		would change before you save it.
	</p>
</details>

<p class="links">
	<a href={resolve('/activities')}>See every activity on Activities</a>
	<a href={resolve('/coach')}>Open Coach</a>
</p>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
	}
	.switch {
		display: inline-flex;
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-control-border);
		border-radius: 999px;
		overflow: hidden;
	}
	.switch label {
		position: relative;
		display: flex;
	}
	.switch input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.switch span {
		min-height: 48px;
		min-width: 5.5rem;
		display: grid;
		place-items: center;
		padding: 0 1.1rem;
		font-weight: 650;
		color: var(--action);
		background: var(--color-surface);
	}
	.switch input:checked + span {
		color: var(--color-on-action);
		background: var(--action);
	}
	.switch input:focus-visible + span {
		outline: 3px solid var(--color-focus);
		outline-offset: -5px;
	}
	.lede {
		max-width: 46rem;
	}
	/* One card each for today's gauges (top) and the PMC over time (under the thresholds). */
	.form {
		margin-block: 1rem 1.5rem;
		padding: clamp(0.75rem, 3vw, 1.25rem);
		border: 1px solid var(--color-border-soft);
		border-radius: 0.75rem;
		background: var(--color-surface);
	}
	.form-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin-bottom: 0.75rem;
	}
	.form-head h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	/* Five short ranges and the two load scopes fit a phone: narrower pills than the sport switch. */
	.range span,
	.scope span {
		min-width: 0;
		padding: 0 0.85rem;
	}
	.as-of {
		margin: 0.5rem 0 0.75rem;
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.how {
		margin-top: 2rem;
		max-width: 46rem;
	}
	.how summary {
		min-height: 48px;
		display: flex;
		align-items: center;
		font-weight: 650;
		color: var(--action);
		cursor: pointer;
	}
	.how summary:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
	.how h2 {
		font-size: 1.05rem;
		margin-top: 1rem;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
	}
	.links a {
		min-height: 48px;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
