<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import { getSport } from '$lib/shared-kernel/sports';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import PerformanceChart from '$lib/contexts/app-shell/ui/PerformanceChart.svelte';
	import FormTiles from '$lib/contexts/analysis/ui/FormTiles.svelte';
	import { latestForm } from '$lib/contexts/analysis/application/queries/progress';
	// Start with the sport handed off by the activity page, then let the local picker drive queries.
	let sport = $state(selectedSport.id);
	let selected = $derived(getSport(sport));
	/** Ask Analysis for the sport's history and method-specific load series on each selection. */
	async function progress(id: string) {
		return (await application()).progress(id);
	}
</script>

<svelte:head><title>Progress · Too Many Watts</title></svelte:head>

<h1>Progress</h1>
<p class="lede">
	How your fitness, fatigue and form changed over time, from the load of your saved activities.
</p>
<div class="training-fields"><SportPicker bind:value={sport} /></div>
{#await progress(sport)}<p role="status">Reading your load history...</p>
{:then result}
	{#if !result.ok}<p role="alert">{result.error}</p>
	{:else if !selected.ok}<p role="alert">{selected.error}</p>
	{:else if !result.value.records.length}
		<p>
			No {selected.value.label.toLowerCase()} activities yet. Record or import one to see a trend.
		</p>
		<p class="links"><a href={resolve('/player')}>Open the cockpit</a></p>
	{:else if !selected.value.metrics.includes('load')}
		<p>{selected.value.label} activities have no training load, so there is no trend to show.</p>
	{:else}
		{@const series = result.value.pmc.filter((entry) => entry.days.length)}
		<FormTiles form={latestForm(selected.value.id, series)} />
		{#if !series.length}
			<p>
				None of these activities has a load score yet. Load needs a threshold in effect on the
				activity's date: <a href={resolve('/athlete')}>set your thresholds on Athlete</a>.
			</p>
		{:else}
			<h2>Fitness, fatigue and form over time (PMC)</h2>
			<p>
				Fitness (CTL), fatigue (ATL) and form (TSB) are estimates. Missing days restart the series.
			</p>
			{#each series as entry (entry.method)}
				{@const days = entry.days}
				{#if series.length > 1}<h3>{entry.method}</h3>{/if}
				<PerformanceChart
					time
					labels={['CTL', 'ATL', 'TSB']}
					table="{entry.method} fitness (CTL), fatigue (ATL) and form (TSB) by day"
					data={[
						days.map((d) => d.day * 86400),
						days.map((d) => d.ctl),
						days.map((d) => d.atl),
						days.map((d) => d.tsb)
					]}
				/>
			{/each}
		{/if}
	{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}

<p class="links">
	<a href={resolve('/activities')}>See every activity on Activities</a>
	<a href={resolve('/coach')}>Open Coach</a>
</p>

<style>
	.lede {
		max-width: 46rem;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
	}
	.links a {
		min-height: 48px;
		display: inline-flex;
		align-items: center;
	}
</style>
