<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Athlete page "Your body": what the athlete's body can do today and nothing about the
	// past. Fitness and form count every sport's load; thresholds, zones, weight and the measured
	// heart limits follow the sport switch and the figure switch. Every write goes through the
	// threshold sheet; the figure choice is kept on this device only.
	import { onMount, tick } from 'svelte';
	import { application, bus, selectedSport } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type { HeartLimits } from '$lib/contexts/analysis/application/queries/heart-limits';
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import type {
		SportZones,
		ThresholdEditInput,
		ThresholdEntryInput,
		ThresholdOverview
	} from '$lib/contexts/analysis/application/dto';
	import type { Body } from '$lib/contexts/analysis/ui/athlete/body';
	import type { LabelField } from '$lib/contexts/analysis/ui/athlete/body-layout';
	import AthletePanel from '$lib/contexts/analysis/ui/athlete/AthletePanel.svelte';
	import ThresholdSheet from '$lib/contexts/analysis/ui/athlete/ThresholdSheet.svelte';
	import { defaultSport, getSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import { err, type Result } from '$lib/shared-kernel/types';
	import { onNewDay } from '../new-day';

	/** The sports to choose from. */
	const sports = Object.values(SPORTS);
	/**
	 * The sport drives the scene, the thresholds and the zones; the form always counts every
	 * sport's load. It starts on the sport chosen last, if this app knows it.
	 */
	let sport = $state<SportId>(getSport(selectedSport.id).ok ? selectedSport.id : defaultSport);
	/** The figure: the man until the page reads a choice made before. */
	let who = $state<Body>('man');
	/** The number of today, counted in days since 1970. */
	const utcDay = () => Math.floor(Date.now() / 86_400_000);
	/** The day the page shows. */
	let today = $state(utcDay());
	/** The same day as a date, such as 2026-12-26. */
	const todayIso = $derived(new Date(today * 86_400_000).toISOString().slice(0, 10));

	/** Everything the app can do for this page. */
	type App = Awaited<ReturnType<typeof application>>;
	/** Run one read or write; a failure to start the app is reported like any other. */
	async function ask<T>(run: (app: App) => Promise<Result<T>>): Promise<Result<T>> {
		try {
			return await run(await application());
		} catch (error) {
			return err(String(error));
		}
	}

	/* ---- today: every sport's form and the measured heart limits ---- */
	let form = $state.raw<Result<CombinedFormDto | null> | null>(null);
	/** The resting and highest heart rate. */
	let limits = $state.raw<Result<HeartLimits> | null>(null);
	/** The number of the newest reading; older answers are ignored. */
	let todayTicket = 0;
	/** What shows now stays until the new values are in. */
	async function readToday() {
		const mine = ++todayTicket;
		const [nextForm, nextLimits] = await Promise.all([
			ask((app) => app.combinedForm()),
			ask((app) => app.readHeartLimits())
		]);
		if (mine !== todayTicket) return;
		form = nextForm;
		limits = nextLimits;
	}

	/* ---- one sport's thresholds, read once for the labels, the table and the sheet ---- */
	type SportView = Readonly<{
		/** The thresholds. */
		overview: Result<ThresholdOverview>;
		/** The training zones. */
		zones: Result<SportZones>;
		/** The weight in kilograms. */
		weight: Result<number | null>;
	}>;
	/** Kept per sport, so switching back shows it at once. */
	let views = $state.raw<Readonly<Record<SportId, SportView>>>({});
	/** What is shown now; null while it is read. */
	const view = $derived(views[sport] ?? null);
	/** The number of the newest reading; older answers are ignored. */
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
		// The page fills the space beside the navigation, like the Coach road.
		setBleed(true);
		void readToday();
		void readView();
		// The figure choice is local; an unreadable store leaves the man chosen for now.
		void ask((app) => Promise.resolve(app.bodyChoice.read())).then((result) => {
			if (result.ok && result.value) who = result.value;
		});
		/** Reads everything again when a new day begins. */
		const newDay = () => {
			today = utcDay();
			void readToday();
			void readView();
		};
		const stop = [
			onNewDay(newDay),
			bus.on('ThresholdsChanged', () => void readView()),
			bus.on('WeightsChanged', () => void readView()),
			bus.on('MorningReadingsRecorded', () => void readToday()),
			// Imports and changed thresholds are scored in the background; follow the result.
			bus.on('AnalysisQueueDrained', ({ recordings }) => {
				if (!recordings) return;
				void readToday();
				void readView();
			})
		];
		return () => {
			setBleed(false);
			for (const off of stop) off();
		};
	});

	/* ---- the second level: one sheet at a time ---- */
	let fieldOpen = $state(false);
	/** Which value the sheet is about. */
	let field = $state<LabelField>('main');

	/** Shows another sport, and remembers it. */
	function chooseSport(id: SportId) {
		sport = selectedSport.id = id;
		void readView();
	}
	/** The figure changes the drawing only; a failed write leaves the choice until the page closes. */
	function chooseWho(next: Body) {
		who = next;
		void ask((app) => Promise.resolve(app.bodyChoice.write(next)));
	}
	/** Opens the sheet for one value. */
	async function openField(next: LabelField) {
		await tick();
		field = next;
		fieldOpen = true;
	}
</script>

<AthletePanel
	{sports}
	{sport}
	onSport={chooseSport}
	{who}
	onWho={chooseWho}
	{form}
	{limits}
	overview={view?.overview ?? null}
	zones={view?.zones ?? null}
	weight={view?.weight ?? null}
	onField={openField}
/>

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
