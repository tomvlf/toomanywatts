<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { defaultSport, getSport, sportId } from '$lib/shared-kernel/sports';
	import { err, ok } from '$lib/shared-kernel/types';
	import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
	import { gpsHelp } from '$lib/contexts/app-shell/ui/permission-help';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { setRideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import InterruptedRides from '$lib/contexts/riding/ui/InterruptedRides.svelte';
	import LiveRecord from '$lib/contexts/riding/ui/record/LiveRecord.svelte';
	import RideFinish from '$lib/contexts/riding/ui/record/RideFinish.svelte';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import RideOptions from './RideOptions.svelte';
	import { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
	import { screenWake } from '$lib/contexts/riding/module';
	import { application, selectedSport } from '$lib/composition';
	import RideStartForm from './RideStartForm.svelte';
	import { StartChoices } from './start-choices.svelte';
	import { UnsavedRides } from './unsaved-rides.svelte';

	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();

	/** Open a saved ride, as the activity page of its sport. */
	async function openActivity(id: string, sport: string) {
		selectedSport.id = sport;
		await goto(resolve('/activity/[id]', { id }));
	}
	/** The ride on this cockpit, from start to save or discard. */
	const session = new RideSession({
		capture: () => import('$lib/activity'),
		screen: screenWake,
		open: openActivity,
		// The rider confirmed leaving mid-ride: continue to the page they chose. The URL is
		// SvelteKit's own navigation target, already resolved against the base path.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		go: (url) => goto(url)
	});
	/** The start form's choices live with the page, so a discarded ride returns to them. */
	const choices = new StartChoices(session);
	const unsaved = new UnsavedRides(session, openActivity);
	onMount(() => unsaved.load());
	beforeNavigate((navigation) => session.guard(navigation));
	// A pending start can outlive navigation; the session checks for that after each step.
	onDestroy(() => session.dispose());
	// Focus view by default during a session; "App" shows the app navigation again.
	$effect(() => {
		setRideFocus(!!session.active && !session.showApp);
	});
	onDestroy(() => setRideFocus(false));

	let link = $derived(page.state.plannedSession);
	let workoutLink = $derived(page.state.workoutId);
	let prescription = $state.raw<CoachDecision['session']>(null);
	let checkingPlan = $state(false);
	let planError = $state('');
	/** The workout whose steps the cockpit runs: an opened workout or the planned session's. */
	let workoutId = $derived(workoutLink ?? prescription?.workoutId);
	let workoutName = $state('');
	let sport = $state(defaultSport);
	let selected = $derived(getSport(sport));
	let mode = $state<'indoor' | 'outdoor'>('indoor');
	let simulate = $state(false);
	/** The ridden line the finish screen engraves, handed over from the riding screen. */
	let finishTrace = $state<readonly { x: number; value: number | null }[]>([]);
	/** The sensors and options sheet, opened from the pause panel. */
	let optionsOpen = $state(false);
	/** The full map dialog, opened from an outside ride's Map button; Leaflet loads on first tap. */
	let mapOpen = $state(false);
	let mapDialog = $state<HTMLDialogElement | null>(null);
	$effect(() => {
		if (!mapDialog) return;
		if (mapOpen && !mapDialog.open) mapDialog.showModal();
		else if (!mapOpen && mapDialog.open) mapDialog.close();
	});
	/** The recorded line and position for the full map, redrawn once per tick. */
	let mapPath = $derived.by(() => {
		void session.live.fixes;
		return session.active && mode === 'outdoor' ? session.active.path() : [];
	});
	let mapPosition = $derived.by(() => {
		void session.live.fixes;
		return mode === 'outdoor' && session.active ? session.active.where() : null;
	});

	$effect(() => {
		const id = workoutId;
		if (!id) return;
		void application()
			.then((app) => app.get(id))
			.then((result) => {
				if (id !== workoutId) return;
				if (!result.ok) {
					if (!session.disposed) session.error = result.error;
					return;
				}
				workoutName = result.value.name;
				if (workoutLink) sport = sportId(result.value.sport);
			})
			.catch((cause: unknown) => {
				if (!session.disposed) session.error = `Cannot read the workout: ${String(cause)}`;
			});
	});
	// Thresholds and commands belong to one sport. Never reinterpret watts as pace on selection.
	$effect(() => {
		if (!selected.ok) return;
		session.command = undefined;
		session.target = null;
		choices.prefill(selected.value);
	});

	async function checkPlannedSession(link: NonNullable<App.PageState['plannedSession']>) {
		const result = await (await application()).coachOverview();
		if (!result.ok) return result;
		const decision = result.value?.decision;
		if (decision?.planId !== link.planId || decision.session?.id !== link.plannedSessionId)
			return err("This session is no longer today's recommendation.");
		return ok(decision.session);
	}
	onMount(() => {
		if (!link) return;
		checkingPlan = true;
		void checkPlannedSession(link)
			.then((result) => {
				if (session.disposed) return;
				if (!result.ok) planError = result.error;
				else {
					prescription = result.value;
					sport = sportId(result.value.sport);
				}
			})
			.catch((cause: unknown) => {
				if (!session.disposed) planError = String(cause);
			})
			.finally(() => {
				if (!session.disposed) checkingPlan = false;
			});
	});
</script>

<svelte:window onkeydown={(event) => session.key(event)} />

{#if selected.ok}
	{@const descriptor = selected.value}
	<!-- During a session the cockpit fills the screen; the heading stays for screen readers. -->
	<h1 class:visually-hidden={!!session.active}>{descriptor.label} cockpit</h1>
	{#if checkingPlan}
		<p role="status">Checking your planned session...</p>
	{:else if planError}
		<p role="alert">{planError}</p>
		<a href={resolve('/coach')}>Coach</a>
	{:else if !session.active}
		<InterruptedRides
			rides={unsaved.listed}
			busy={session.busy}
			onsave={(id) => void unsaved.save(id)}
			ondiscard={(id) => void unsaved.discard(id)}
		/>
		<RideStartForm
			{session}
			{choices}
			{descriptor}
			bind:sport
			bind:mode
			bind:simulate
			bind:planError
			{link}
			{workoutId}
			{workoutName}
			{prescription}
			{checkPlannedSession}
		/>
	{:else if session.review}
		<!-- The frozen ride waits on its finish screen until saved or discarded. -->
		<RideFinish
			{session}
			trace={finishTrace}
			pace={descriptor.unit === 'pace'}
			ondiscard={() => {
				session.discard();
				finishTrace = [];
			}}
		/>
	{:else}
		<!-- Every ride rides on the record now. -->
		<LiveRecord
			{session}
			pace={descriptor.unit === 'pace'}
			onfinish={(trace) => {
				finishTrace = trace;
				void session.finish();
			}}
			onoptions={() => (optionsOpen = true)}
			onmap={() => (mapOpen = true)}
			errorHelp={(error) => gpsHelp(error, true)}
		/>
	{/if}
	{#if session.active}
		<RideOptions {session} controls={descriptor.indoorControl} bind:open={optionsOpen} />
	{/if}
	{#if mapOpen && session.active}
		<dialog
			bind:this={mapDialog}
			class="map-dialog"
			aria-label="Live map of the recording"
			onclose={() => (mapOpen = false)}
			onclick={(event) => {
				if (event.target === mapDialog) mapOpen = false;
			}}
		>
			<MapPane path={mapPath} position={mapPosition} {tiles} label="Live map of the recording" />
			<button type="button" class="map-close" onclick={() => (mapOpen = false)}>Close</button>
		</dialog>
	{/if}
{:else}<p role="alert">{selected.error}</p>{/if}
{#if session.error && !session.active}<p role="alert">{session.error}</p>{/if}
{#if session.error && !session.active && mode === 'outdoor' && gpsHelp(session.error)}<p>
		{gpsHelp(session.error)}
	</p>{/if}

<style>
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.map-dialog {
		width: min(60rem, calc(100% - 2rem));
		height: min(80dvh, 46rem);
		padding: 0;
		border: 0;
		border-radius: 1rem;
		background: var(--color-surface);
		overflow: hidden;
	}
	.map-dialog::backdrop {
		background: var(--color-shadow);
	}
	.map-close {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
		min-height: 3rem;
		padding: 0 1rem;
		border: 0;
		border-radius: 1.5rem;
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
