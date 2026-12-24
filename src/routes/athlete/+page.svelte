<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Athlete page, reimplemented as prototype 9 of docs/prototypes/athlete/ ("The bottle":
	// hero with the bottle and the month shelf, panel rows opening sheets). Fitness, fatigue and
	// form count every sport's load; thresholds, zones and weight follow the sport switch.
	import { onMount } from 'svelte';
	import { application, selectedSport } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type {
		EstimatedHrInput,
		EstimatedPaceInput,
		ThresholdEntryInput
	} from '$lib/contexts/analysis/application/dto';
	import type { PmcPoint } from '$lib/contexts/analysis/application/queries/progress';
	import AthletePanel from '$lib/contexts/analysis/ui/athlete/AthletePanel.svelte';
	import BottleHero from '$lib/contexts/analysis/ui/athlete/BottleHero.svelte';
	import ThresholdSheet from '$lib/contexts/analysis/ui/athlete/ThresholdSheet.svelte';
	import ZonesSheet from '$lib/contexts/analysis/ui/athlete/ZonesSheet.svelte';
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import type { ID } from '$lib/shared-kernel/types';

	const sports = Object.values(SPORTS);
	/**
	 * The sport drives the scene, the thresholds and the zones; the bottle always counts every
	 * sport's load. It starts on the sport handed over by an activity page.
	 */
	let sport = $state<SportId>(selectedSport.id);
	const today = Math.floor(Date.now() / 86_400_000);
	const todayIso = new Date().toISOString().slice(0, 10);

	let days = $state<readonly PmcPoint[] | null>(null);
	let loadError = $state<string | null>(null);

	onMount(() => {
		// The bottle page fills the space beside the navigation, like the Coach road.
		setBleed(true);
		void (async () => {
			const result = await (await application()).combinedProgress();
			if (!result.ok) loadError = result.error;
			else days = result.value.pmc[0]?.days ?? [];
		})();
		return () => setBleed(false);
	});

	/* ---- the second level: one sheet at a time ---- */
	let fieldOpen = $state(false);
	let zonesOpen = $state(false);
	let field = $state<'main' | 'hr' | 'kg'>('main');

	function chooseSport(id: SportId) {
		sport = id;
		fieldOpen = false;
		zonesOpen = false;
	}
	function openField(next: 'main' | 'hr' | 'kg') {
		field = next;
		zonesOpen = false;
		fieldOpen = true;
	}

	/** Thresholds are dated here only; the cockpit's per-session values never edit them. */
	const facade = {
		history: async (id: SportId) => (await application()).readThresholdHistory(id),
		overview: async (id: SportId) => (await application()).readThresholdOverview(id),
		zones: async (id: SportId) => (await application()).readCurrentZones(id),
		weight: async () => (await application()).readCurrentBodyWeight(),
		preview: async (input: ThresholdEntryInput) => (await application()).previewThresholdEntry(input),
		record: async (input: ThresholdEntryInput) => (await application()).recordThresholdEntry(input),
		remove: async (id: ID) => (await application()).removeThresholdEntry(id),
		estimatePace: async (id: SportId) => (await application()).readPaceEstimates(id),
		recordPace: async (input: EstimatedPaceInput) => (await application()).recordEstimatedPace(input),
		estimateHr: async (id: SportId) => (await application()).readHrEstimates(id),
		recordHr: async (input: EstimatedHrInput) => (await application()).recordEstimatedHr(input)
	};
</script>

<div class="athlete">
	<BottleHero {days} {today} {sport} {sports} onSport={chooseSport} error={loadError} />
	<AthletePanel
		{sport}
		overview={facade.overview}
		zones={facade.zones}
		weight={facade.weight}
		onField={openField}
		onZones={() => (zonesOpen = true)}
	/>
</div>

<ThresholdSheet
	bind:open={fieldOpen}
	{sport}
	{field}
	today={todayIso}
	history={facade.history}
	overview={facade.overview}
	weight={facade.weight}
	preview={facade.preview}
	record={facade.record}
	remove={facade.remove}
	estimatePace={facade.estimatePace}
	recordPace={facade.recordPace}
	estimateHr={facade.estimateHr}
	recordHr={facade.recordHr}
/>
<ZonesSheet bind:open={zonesOpen} {sport} zones={facade.zones} onField={openField} />

<style>
	.athlete {
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
	}
	@media (min-width: 900px) {
		.athlete {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 24rem;
			grid-template-rows: minmax(0, 1fr);
			overflow: hidden;
		}
	}
</style>
