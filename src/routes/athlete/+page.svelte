<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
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
		EstimatedHrInput,
		ThresholdEntryInput,
		ThresholdSuggestion
	} from '$lib/contexts/analysis/application/dto';
	import { getSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { ID } from '$lib/shared-kernel/types';

	const sports = Object.values(SPORTS);
	/**
	 * The sport drives the thresholds strip, the zones and the history; fitness, fatigue and form
	 * count every sport. It starts on the sport handed over by an activity page.
	 */
	let sport = $state<SportId>(selectedSport.id);
	/** The chart's range; the gauges always show the newest day. */
	let range = $state<PmcRange>('3m');
	const today = Math.floor(Date.now() / 86_400_000);
	const rangeName = (id: PmcRange) => PMC_RANGES.find((option) => option.id === id)!.name;
	const label = (id: SportId) => {
		const found = getSport(id);
		return found.ok ? found.value.label : id;
	};
	/**
	 * Fitness, fatigue and form belong to the athlete, not to one sport: every sport's load is
	 * added up, because fatigue from a ride carries into the next run. Only thresholds and
	 * zones follow the sport switch. The caption names what was added, so a sum of differently
	 * measured loads never passes for one sport's load.
	 */
	type FormView =
		| { ok: false; error: string }
		| { ok: true; message: string }
		| { ok: true; series: PmcSeries[]; source: string; several: boolean };
	async function formView(): Promise<FormView> {
		const result = await (await application()).combinedProgress();
		if (!result.ok) return result;
		const { sports, methods, pmc } = result.value;
		if (!pmc.length)
			return {
				ok: true,
				message: 'No load yet. Set a threshold below, then record or import an activity.'
			};
		return {
			ok: true,
			series: pmc,
			source: combinedSource(sports, methods, label),
			several: sports.length > 1
		};
	}
	/** One read for the gauges and the chart; switching sport does not change it. */
	const load = formView();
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
			(await application()).recordEstimatedPace(input),
		estimateHr: async (id: string) => (await application()).readHrEstimates(id),
		recordHr: async (input: EstimatedHrInput) => (await application()).recordEstimatedHr(input)
	};

	const use = (suggestion: ThresholdSuggestion, field: 'primary' | 'hr') =>
		history?.fill(suggestion, field);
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

<!-- Today first: the three gauges. The chart over time follows the thresholds below. -->
<section class="form" aria-labelledby="form-heading">
	<h2 id="form-heading">Fitness, fatigue and form</h2>
	{#await load}<p role="status">Loading…</p>
	{:then view}
		{#if !view.ok}<p role="alert">{view.error}</p>
		{:else if 'message' in view}<p>{view.message}</p>
		{:else}
			{@const latest = latestForm(sport, view.series)}
			{#if latest}
				<FormGauges {...formGauges(view.series[0]!.days)} />
				<p class="as-of">
					{dayLabel(latest.day)} · not medical advice
				</p>
			{/if}
		{/if}
	{:catch error}<p role="alert">{String(error)}</p>{/await}
</section>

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
					<h2 id="pmc-heading">Over time (PMC)</h2>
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
				{#if !shown.length}
					<p>No load in {rangeName(range)}.</p>
				{:else}
					{#each shown as entry (entry.method)}
						{@const days = entry.days}
						<PerformanceChart
							time
							labels={['CTL', 'ATL', 'TSB']}
							table="Fitness (CTL), fatigue (ATL) and form (TSB) by day, {view.source}"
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
	.form h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	/* Five short ranges fit a phone: narrower pills than the sport switch. */
	.range span {
		min-width: 0;
		padding: 0 0.85rem;
	}
	#form-heading {
		margin-bottom: 0.75rem;
	}
	.as-of {
		margin: 0.5rem 0 0;
		font-size: 0.9rem;
		color: var(--color-muted);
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
