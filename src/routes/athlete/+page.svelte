<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Athlete page, reimplemented as prototype 9 of docs/prototypes/athlete/ ("The bottle":
	// hero with the bottle and the month shelf, panel rows opening sheets). Fitness, fatigue and
	// form count every sport's load; thresholds, zones and weight follow the sport switch.
	import { onMount, tick } from 'svelte';
	import { application, bus, selectedSport } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type {
		SportZones,
		ThresholdEditInput,
		ThresholdEntryInput,
		ThresholdOverview
	} from '$lib/contexts/analysis/application/dto';
	import type { PmcPoint } from '$lib/contexts/analysis/application/queries/progress';
	import AthletePanel from '$lib/contexts/analysis/ui/athlete/AthletePanel.svelte';
	import BottleHero from '$lib/contexts/analysis/ui/athlete/BottleHero.svelte';
	import ThresholdSheet from '$lib/contexts/analysis/ui/athlete/ThresholdSheet.svelte';
	import ZonesSheet from '$lib/contexts/analysis/ui/athlete/ZonesSheet.svelte';
	import { defaultSport, getSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import { err, type Result } from '$lib/shared-kernel/types';

	const sports = Object.values(SPORTS);
	/**
	 * The sport drives the scene, the thresholds and the zones; the bottle always counts every
	 * sport's load. It starts on the sport handed over by an activity page, if this app knows it.
	 */
	let sport = $state<SportId>(getSport(selectedSport.id).ok ? selectedSport.id : defaultSport);
	const utcDay = () => Math.floor(Date.now() / 86_400_000);
	let today = $state(utcDay());
	const todayIso = $derived(new Date(today * 86_400_000).toISOString().slice(0, 10));

	type App = Awaited<ReturnType<typeof application>>;
	/** Run one read or write; a failure to start the app is reported like any other. */
	async function ask<T>(run: (app: App) => Promise<Result<T>>): Promise<Result<T>> {
		try {
			return await run(await application());
		} catch (error) {
			return err(String(error));
		}
	}

	/* ---- the bottle: every sport's load ---- */
	let days = $state.raw<readonly PmcPoint[] | null>(null);
	let loadError = $state<string | null>(null);
	let loadTicket = 0;
	async function readLoad() {
		const mine = ++loadTicket;
		const result = await ask((app) => app.combinedProgress());
		if (mine !== loadTicket) return;
		loadError = result.ok ? null : result.error;
		if (result.ok) days = result.value.pmc[0]?.days ?? [];
	}

	/* ---- one sport's thresholds, read once for the panel and both sheets ---- */
	type SportView = Readonly<{
		overview: Result<ThresholdOverview>;
		zones: Result<SportZones>;
		weight: Result<number | null>;
	}>;
	/** Kept per sport, so switching back shows it at once. */
	let views = $state.raw<Readonly<Record<SportId, SportView>>>({});
	const view = $derived(views[sport] ?? null);
	let viewTicket = 0;
	/** Reread the shown sport; what it shows now stays until the new values are in. */
	async function readView() {
		const mine = ++viewTicket;
		const id = sport;
		const [overview, zones, weight] = await Promise.all([
			ask((app) => app.readThresholdOverview(id)),
			ask((app) => app.readCurrentZones(id)),
			ask((app) => app.readCurrentBodyWeight())
		]);
		if (mine === viewTicket) views = { ...views, [id]: { overview, zones, weight } };
	}

	onMount(() => {
		// The bottle page fills the space beside the navigation, like the Coach road.
		setBleed(true);
		void readLoad();
		void readView();
		/** An installed app stays open overnight: "Today" follows the date when it returns. */
		const onVisible = () => {
			if (document.hidden || utcDay() === today) return;
			today = utcDay();
			void readLoad();
			void readView();
		};
		document.addEventListener('visibilitychange', onVisible);
		const stop = [
			bus.on('ThresholdsChanged', () => void readView()),
			bus.on('PastWeightsRecorded', () => void readView()),
			// Imports and changed thresholds are scored in the background; follow the result.
			bus.on('AnalysisQueueDrained', ({ recordings }) => {
				if (!recordings) return;
				void readLoad();
				void readView();
			})
		];
		return () => {
			setBleed(false);
			document.removeEventListener('visibilitychange', onVisible);
			for (const off of stop) off();
		};
	});

	/* ---- the second level: one sheet at a time ---- */
	let fieldOpen = $state(false);
	let zonesOpen = $state(false);
	let field = $state<'main' | 'hr' | 'kg'>('main');

	function chooseSport(id: SportId) {
		sport = id;
		void readView();
	}
	async function openField(next: 'main' | 'hr' | 'kg') {
		// Close the zones first: focus is back on the page then, where this sheet returns it.
		zonesOpen = false;
		await tick();
		field = next;
		fieldOpen = true;
	}
</script>

<div class="athlete">
	<BottleHero {days} {today} {sport} {sports} onSport={chooseSport} error={loadError} />
	<AthletePanel
		{sport}
		overview={view?.overview ?? null}
		zones={view?.zones ?? null}
		weight={view?.weight ?? null}
		onField={openField}
		onZones={() => (zonesOpen = true)}
	/>
</div>

<!-- Thresholds are dated here only; the cockpit's per-session values never edit them. -->
<ThresholdSheet
	bind:open={fieldOpen}
	{sport}
	{field}
	today={todayIso}
	overview={view?.overview ?? null}
	weight={view?.weight ?? null}
	history={(id) => ask((app) => app.readThresholdHistory(id))}
	weights={() => ask((app) => app.readWeightHistory())}
	preview={(input: ThresholdEntryInput) => ask((app) => app.previewThresholdEntry(input))}
	edit={(input: ThresholdEditInput) => ask((app) => app.editThreshold(input))}
	estimatePace={(id) => ask((app) => app.readPaceEstimates(id))}
	recordPace={(input) => ask((app) => app.recordEstimatedPace(input))}
	estimateHr={(id) => ask((app) => app.readHrEstimates(id))}
	recordHr={(input) => ask((app) => app.recordEstimatedHr(input))}
/>
<ZonesSheet bind:open={zonesOpen} {sport} zones={view?.zones ?? null} onField={openField} />

<style>
	.athlete {
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		overflow-y: auto;
		scroll-behavior: smooth;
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
