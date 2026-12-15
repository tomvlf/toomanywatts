<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import ThresholdHistory from '$lib/contexts/analysis/ui/ThresholdHistory.svelte';
	import ThresholdSummary from '$lib/contexts/analysis/ui/ThresholdSummary.svelte';
	import TrainingZones from '$lib/contexts/analysis/ui/TrainingZones.svelte';
	import type {
		EstimatedPaceInput,
		ThresholdEntryInput,
		ThresholdSuggestion
	} from '$lib/contexts/analysis/application/dto';
	import { defaultSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { ID } from '$lib/shared-kernel/types';

	const sports = Object.values(SPORTS);
	/** One sport drives the whole page: the strip, the zones, the history and the form. */
	let sport = $state<SportId>(defaultSport);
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
	Your thresholds today, the training zones they give and how they changed. Progress and the coach
	work from the load they produce.
</p>

<ThresholdSummary
	{sport}
	overview={async (id) => (await application()).readThresholdOverview(id)}
	{use}
/>
<TrainingZones {sport} zones={async (id) => (await application()).readCurrentZones(id)} />
<ThresholdHistory bind:this={history} {sport} {...thresholds} />

<details class="how">
	<summary>How these are calculated</summary>
	<h2>Zones</h2>
	<p>
		Zones come from the thresholds in effect today, after Joe Friel’s seven-zone tables for heart
		rate and pace and Andrew Coggan’s seven power levels. They describe your thresholds; they are
		not a target and not medical advice. The colours match the zone bands of the workout profiles.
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
	<a href={resolve('/progress')}>See your load on Progress</a>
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
