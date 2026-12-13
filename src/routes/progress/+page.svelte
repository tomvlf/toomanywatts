<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import { getSport } from '$lib/shared-kernel/sports';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	import PerformanceChart from '$lib/contexts/app-shell/ui/PerformanceChart.svelte';
	// Start with the sport handed off by the activity page, then let the local picker drive queries.
	let sport = $state(selectedSport.id);
	let selected = $derived(getSport(sport));
	/** Ask Analysis for history and method-specific load series together on each sport selection. */
	async function progress(id: string) {
		return (await application()).progress(id);
	}
</script>

<h1>Progress</h1>
<div class="training-fields"><SportPicker bind:value={sport} /></div>
{#await progress(sport)}<p>Reading activities...</p>
{:then result}
	{#if !result.ok}<p role="alert">{result.error}</p>
	{:else if !result.value.records.length}
		<p>No activities for this sport yet.</p>
		<a href={resolve('/player')}>Open the cockpit</a>
	{:else}
		<p>Latest activity</p>
		<ActivityMetrics record={result.value.records[0]} />
		{#if selected.ok && selected.value.metrics.includes('load')}
			<h2>Performance management chart (PMC)</h2>
			<p>
				Fitness (CTL), fatigue (ATL) and balance (TSB) are estimates. Missing days restart the
				series.
			</p>
			{#each result.value.pmc as series (series.method)}
				{@const days = series.days}
				<h3>{series.method}</h3>
				{#if days.length}
					<PerformanceChart
						time
						labels={['CTL', 'ATL', 'TSB']}
						table="{series.method} fitness (CTL), fatigue (ATL) and balance (TSB) by day"
						data={[
							days.map((d) => d.day * 86400),
							days.map((d) => d.ctl),
							days.map((d) => d.atl),
							days.map((d) => d.tsb)
						]}
					/>
					{@const latest = days[days.length - 1]}
					<p>
						CTL {latest.ctl?.toFixed(2) ?? '--'} / ATL {latest.atl?.toFixed(2) ?? '--'} / TSB {latest.tsb?.toFixed(
							2
						) ?? '--'}
					</p>
				{:else}<p>--</p>{/if}
			{:else}<p>--</p>{/each}
		{/if}
		<h2>Activity history</h2>
		{#if selected.ok && selected.value.outdoorSensors.includes('gps')}
			<a href={resolve('/heatmap')} onclick={() => (selectedSport.id = sport)}>View heatmap</a>
		{/if}
		<ul>
			{#each result.value.records as record (record.id)}
				<li>
					<a href={resolve('/activity/[id]', { id: record.id })}>
						{record.recordedAt == null
							? 'Undated activity'
							: new Date(record.recordedAt).toLocaleString()}
						{record.simulated ? ' (simulated)' : ''}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}
