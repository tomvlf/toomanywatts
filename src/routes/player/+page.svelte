<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { closeSheetOnBack } from '$lib/ui/back';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { defaultSport, getSport, sportId, sportName } from '$lib/shared-kernel/sports';
	import { err, ok } from '$lib/shared-kernel/types';
	import type { ConnectionDto } from '$lib/contexts/devices/application/dto';
	import { GPS_UNAVAILABLE, gpsHelp } from '$lib/contexts/app-shell/ui/permission-help';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { setRideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import { messages as shellMessages } from '$lib/contexts/app-shell/ui/messages';
	import { messages } from '$lib/contexts/riding/ui/messages';
	import InterruptedRides from '$lib/contexts/riding/ui/InterruptedRides.svelte';
	import LiveRecord from '$lib/contexts/riding/ui/record/LiveRecord.svelte';
	import type { RiddenRecord } from '$lib/contexts/riding/ui/record/ride-pieces';
	import RideFinish from '$lib/contexts/riding/ui/record/RideFinish.svelte';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import RideOptions from './RideOptions.svelte';
	import StartShelf from './StartShelf.svelte';
	import { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
	import {
		application,
		chosenPerson,
		devices,
		outdoor,
		screenWake,
		selectedSport
	} from '$lib/composition';
	import { StartChoices } from './start-choices.svelte';
	import { UnsavedRides } from './unsaved-rides.svelte';
	import { loadShelf, type ShelfRecord, type ShelfState } from './shelf';
	import { prepareRide } from './prepare-ride';

	/** The man or the woman on the records, as chosen on the Athlete page. */
	const who = chosenPerson();
	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();
	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();

	/** Open a saved ride, as the activity page of its sport. */
	async function openActivity(id: string, sport: string, replace = false) {
		selectedSport.id = sport;
		await goto(resolve('/activity/[id]', { id }), { replace });
	}
	/** The ride on this cockpit, from start to save or discard. */
	const session = new RideSession({
		capture: () => import('$lib/activity'),
		screen: screenWake,
		// The saved ride takes the cockpit's place: Back goes to the page before the ride, not to
		// a start screen for a session that is done.
		open: (id, sport) => openActivity(id, sport, true),
		// The rider confirmed leaving mid-ride: continue to the page they chose. The URL is
		// SvelteKit's own navigation target, already resolved against the base path.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		go: (url) => goto(url)
	});
	/** The start screen's choices live with the page, so a discarded ride returns to them. */
	const choices = new StartChoices(session);
	/** Rides that were not saved, for example after the browser was closed. */
	const unsaved = new UnsavedRides(session, openActivity);
	onMount(() => unsaved.load());
	// Back closes an open sheet first; only then does it ask about the ride.
	beforeNavigate((navigation) => {
		if (!closeSheetOnBack(navigation)) session.guard(navigation);
	});
	// A pending start can outlive navigation; the session checks for that after each step.
	onDestroy(() => session.dispose());
	// Focus view by default during a session; "App" shows the app navigation again.
	$effect(() => {
		setRideFocus(!!session.active && !session.showApp);
	});
	onDestroy(() => setRideFocus(false));

	/** The planned workout the rider came for. */
	let link = $derived(page.state.plannedSession);
	/** The workout the rider came for. */
	let workoutLink = $derived(page.state.workoutId);
	/** A sport that can be recorded here; a swimmer starts on the first sport that can. */
	function recorded(id: string) {
		const found = getSport(id);
		return found.ok && !found.value.records ? defaultSport : sportId(id);
	}
	/** The chosen sport. */
	let sport = $state(recorded(page.state.sport ?? selectedSport.id));
	/**
	 * The radios start on the sport of what the rider came for, once; then they are the rider's.
	 * A page that sends a sport has let the rider choose it already.
	 */
	let sportChosen = page.state.sport !== undefined;
	/** The Train sheet also opens this page while it is on screen: the same choice, made again. */
	$effect(() => {
		if (page.state.sport) sport = recorded(page.state.sport);
		if (page.state.sport || page.state.plannedSession) sportChosen = !!page.state.sport;
	});
	/** What the app knows about the chosen sport. */
	let selected = $derived(getSport(sport));
	/** The sport the ride on screen runs, once one has started; the radios' before that. */
	let riding = $derived(getSport(session.sport || sport));
	/** Whether this device can tell where it is. */
	const gpsAvailable =
		typeof navigator !== 'undefined' && isSecureContext && !!navigator.geolocation;
	/** The ridden line the finish screen engraves, handed over from the riding screen. */
	let ridden = $state.raw<RiddenRecord | null>(null);
	/** The sensors and options sheet, opened from the start shelf or the pause panel. */
	let optionsOpen = $state(false);
	/** Why the last start was refused over a field of the sheet; it opens with the message there. */
	let refusal = $state<{ field: 'threshold' | 'course' | 'weight'; message: string } | null>(null);
	/** The full map dialog, opened from an outside ride's Map button; Leaflet loads on first tap. */
	let mapOpen = $state(false);
	/** The large map on the page. */
	let mapDialog = $state<HTMLDialogElement | null>(null);
	$effect(() => {
		if (!mapDialog) return;
		if (mapOpen && !mapDialog.open) mapDialog.showModal();
		else if (!mapOpen && mapDialog.open) mapDialog.close();
	});
	/** The recorded line and position for the full map, redrawn once per tick. */
	let mapPath = $derived.by(() => {
		void session.live.fixes;
		return session.active && session.mode === 'outdoor' ? session.active.path() : [];
	});
	/** Where the rider is now; null when unknown. */
	let mapPosition = $derived.by(() => {
		void session.live.fixes;
		return session.mode === 'outdoor' && session.active ? session.active.where() : null;
	});

	/** What the sheet's opener names: the connected sensors, the simulator, or none. */
	let deviceRows = $state<ConnectionDto[]>([]);
	onMount(() => {
		/** Stops following the sensors. */
		let stop = () => {};
		void devices().then((app) => {
			stop = app.status.subscribe((next) => (deviceRows = next));
		});
		return () => stop();
	});
	/** The names of the connected sensors. */
	let connectedNames = $derived(
		deviceRows
			.filter((row) => row.state === 'connected')
			.map((row) => row.device?.name ?? row.protocol)
	);
	/** The words on the button for the options. */
	let optionsLabel = $derived(
		choices.simulate
			? m.simulator
			: connectedNames.length
				? connectedNames.join(', ')
				: m.no_sensors
	);

	// Thresholds and commands belong to one sport. Never reinterpret watts as pace on selection.
	$effect(() => {
		if (!selected.ok) return;
		session.command = undefined;
		session.target = null;
		choices.prefill(selected.value);
	});

	/** The shelf on offer, loaded from the page's link, the radios and the sheet's choices. */
	let shelf = $state.raw<ShelfState | null>(null);
	/** True while the start screen is being read. */
	let shelfLoading = $state(false);
	/** Why the planned workout could not be read, in words. */
	let planError = $state('');
	/** The number of the newest reading; older answers are ignored. */
	let loadGen = 0;
	$effect(() => {
		const descriptor = selected;
		if (!descriptor.ok || session.active) return;
		const input = {
			workoutLink,
			link,
			sport,
			descriptor: descriptor.value,
			threshold: choices.threshold,
			courseChoice: choices.courseChoice,
			gpsAvailable,
			course: page.state.course,
			freeFirst: page.state.free
		};
		const gen = ++loadGen;
		shelfLoading = true;
		void loadShelf(input, {
			getWorkout: async (id) => (await application()).get(id),
			loadPlan: (id, ftp) => import('$lib/activity').then((m) => m.loadWorkoutPlan(id, ftp)),
			listCourses: () => import('$lib/activity').then((m) => m.listCourses()),
			loadCourse: (source) => import('$lib/activity').then((m) => m.loadCourse(source)),
			coachOverview: () => application().then((app) => app.coachOverview())
		})
			.then((state) => {
				if (gen !== loadGen || session.disposed) return;
				const lead = state.leadSport;
				if (!sportChosen && lead && lead !== sport && recorded(lead) === lead) {
					// Loads again for that sport, with its own thresholds.
					sportChosen = true;
					sport = lead;
					return;
				}
				shelf = state;
				planError = state.planError;
			})
			.catch((cause: unknown) => {
				if (gen !== loadGen || session.disposed) return;
				planError = m.cannot_load_shelf(String(cause));
			})
			.finally(() => {
				if (gen === loadGen && !session.disposed) shelfLoading = false;
			});
	});

	/** Checks that this is still the workout the coach advises for today. */
	async function checkPlannedSession(link: NonNullable<App.PageState['plannedSession']>) {
		const result = await (await application()).coachOverview();
		if (!result.ok) return result;
		const decision = result.value?.decision;
		if (decision?.planId !== link.planId || decision.session?.id !== link.plannedSessionId)
			return err(m.session_not_recommended);
		return ok(decision.session);
	}

	/** Store a chosen GPX file as a route for indoor course rides; it never leaves the device. */
	async function importRoute(xml: string) {
		const app = await outdoor();
		const imported = await app.importRoute({ id: crypto.randomUUID(), source: { xml } });
		return imported.ok ? ok({ id: imported.value.id, name: imported.value.name }) : imported;
	}
	/** A stored route is offered at once: the shelf reloads around the new choice. */
	function onImported(route: { id: string; name: string | null }) {
		choices.courseChoice = `route:${route.id}`;
	}

	/**
	 * Start the record the rider chose. The order before a start does not change: checks first,
	 * sound inside the tap, then session.start. A refusal over a field of the options sheet opens
	 * the sheet with the message at that field.
	 */
	function play(record: ShelfRecord) {
		if (session.busy) return;
		session.error = session.status = '';
		refusal = null;
		const found = getSport(record.sport);
		if (!found.ok) {
			session.error = found.error;
			return;
		}
		const descriptor = found.value;
		const pace = descriptor.unit === 'pace';
		if (record.mode === 'outdoor' && !gpsAvailable) {
			session.error = GPS_UNAVAILABLE;
			return;
		}
		// Create audio inside the gesture, before any await, or the browser keeps it suspended.
		if (choices.beep && record.workoutId && record.mode === 'indoor' && !session.audio) {
			try {
				session.audio = new AudioContext();
			} catch (cause) {
				session.error = m.sound_unavailable(String(cause));
				return;
			}
		}
		const threshold = choices.threshold;
		const parts = /^(\d+):([0-5]\d)$/.exec(threshold);
		const value = pace
			? parts
				? Number(parts[1]) * 60 + Number(parts[2])
				: NaN
			: Number(threshold);
		if (threshold && (!Number.isFinite(value) || value <= 0)) {
			refusal = {
				field: 'threshold',
				message: pace ? m.enter_positive_pace : m.enter_positive_ftp
			};
			optionsOpen = true;
			return;
		}
		// Native validation is off, so this is the one place bad input is reported.
		const hr = choices.hr;
		if (hr != null && (!Number.isFinite(hr) || hr < 1)) {
			refusal = { field: 'threshold', message: m.enter_positive_hr };
			optionsOpen = true;
			return;
		}
		void session.start(() =>
			prepareRide({
				session,
				choices,
				record,
				descriptor,
				value,
				checkPlannedSession,
				onPlanError: (message) => (planError = message),
				onSheetError: (field, message) => {
					refusal = { field, message };
					optionsOpen = true;
				},
				simulate: choices.simulate
			})
		);
	}
</script>

<svelte:window onkeydown={(event) => session.key(event)} />

{#if selected.ok}
	{const descriptor = $derived(selected.value)}
	<!-- The heading names the cockpit for screen readers in every state; the screen shows the record. -->
	<h1 class="visually-hidden">
		{m.cockpit_title(
			riding.ok
				? sportName(riding.value.id, riding.value.label)
				: sportName(descriptor.id, descriptor.label)
		)}
	</h1>
	{#if !session.active}
		<StartShelf
			records={shelf?.records ?? []}
			busy={session.busy}
			loading={shelfLoading}
			bind:sport={
				() => sport,
				(next) => {
					sportChosen = true;
					sport = selectedSport.id = sportId(next);
				}
			}
			showSport={!link}
			{optionsLabel}
			{who}
			onplay={play}
			onoptions={() => {
				refusal = null;
				optionsOpen = true;
			}}
		>
			{#snippet above()}
				<InterruptedRides
					rides={unsaved.listed}
					busy={session.busy}
					onsave={(id) => void unsaved.save(id)}
					ondiscard={(id) => void unsaved.discard(id)}
				/>
				{#if shelfLoading}
					<p role="status">{link ? m.checking_session : m.loading_rides}</p>
				{/if}
				{#if session.error}<p class="error" role="alert">{phrase(session.error)}</p>
					{#if gpsHelp(session.error)}<p>{phrase(gpsHelp(session.error) ?? '')}</p>{/if}{/if}
				{#if planError}
					<p class="error" role="alert">
						{phrase(planError)} <a href={resolve('/coach')}>{shellMessages().pages.coach}</a>
					</p>
				{/if}
				{#each shelf?.notices ?? [] as notice (notice)}<p class="notice">{phrase(notice)}</p>{/each}
			{/snippet}
		</StartShelf>
	{:else if session.review}
		<!-- The frozen ride waits on its finish screen until saved or discarded. -->
		<RideFinish
			{session}
			{ridden}
			pace={riding.ok && riding.value.unit === 'pace'}
			rowing={riding.ok && riding.value.id === 'row'}
			ondiscard={() => {
				session.discard();
				ridden = null;
			}}
		/>
	{:else}
		<!-- Every ride rides on the record now. -->
		<LiveRecord
			{session}
			pace={riding.ok && riding.value.unit === 'pace'}
			rowing={riding.ok && riding.value.id === 'row'}
			onfinish={(record) => {
				ridden = record;
				void session.finish();
			}}
			onoptions={() => (optionsOpen = true)}
			onmap={() => (mapOpen = true)}
			errorHelp={(error) => gpsHelp(error, true)}
		/>
	{/if}
	<RideOptions
		{session}
		controls={riding.ok ? riding.value.indoorControl : []}
		bind:open={optionsOpen}
		choices={session.active ? null : choices}
		pace={descriptor.unit === 'pace'}
		simulatorOffered={!link}
		courseOffered={descriptor.indoorControl.includes('slope')}
		shiftingOffered={descriptor.indoorControl.includes('erg')}
		courses={shelf?.courses ?? []}
		{refusal}
		importRoute={session.active ? null : importRoute}
		onimported={session.active ? null : onImported}
	/>
	{#if mapOpen && session.active}
		<dialog
			bind:this={mapDialog}
			class="map-dialog"
			aria-label={m.live_map}
			onclose={() => (mapOpen = false)}
			onclick={(event) => {
				if (event.target === mapDialog) mapOpen = false;
			}}
		>
			<MapPane path={mapPath} position={mapPosition} {tiles} label={m.live_map} />
			<button type="button" class="map-close" onclick={() => (mapOpen = false)}>{m.close}</button>
		</dialog>
	{/if}
{:else}<p role="alert">{phrase(selected.error)}</p>{/if}

<style>
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.notice {
		color: var(--color-record-muted);
	}
	.error {
		color: var(--color-record-bad);
	}
	.error a {
		color: var(--color-record-ink);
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
