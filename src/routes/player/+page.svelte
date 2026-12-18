<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import { defaultSport, getSport, sportId } from '$lib/shared-kernel/sports';
	import { err, ok } from '$lib/shared-kernel/types';
	import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import { GPS_UNAVAILABLE, gpsHelp } from '$lib/contexts/app-shell/ui/permission-help';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import {
		CONTROL_LABELS,
		CONTROL_UNITS,
		elapsed,
		kilojoules,
		kilometres,
		powerZone,
		powerZoneLabel,
		zoneBarPosition,
		speedLabel,
		stepSize
	} from '$lib/contexts/riding/ui/cockpit';
	import type { InterruptedRide } from '$lib/activity';
	import WorkoutPanel from '$lib/contexts/riding/ui/WorkoutPanel.svelte';
	import LivePower from '$lib/contexts/riding/ui/LivePower.svelte';
	import TargetCard from '$lib/contexts/riding/ui/TargetCard.svelte';
	import { setRideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import InterruptedRides from '$lib/contexts/riding/ui/InterruptedRides.svelte';
	import GpxRouteImport from '$lib/contexts/outdoor/ui/GpxRouteImport.svelte';
	import CourseCard from '$lib/contexts/riding/ui/CourseCard.svelte';
	import GearCard from '$lib/contexts/riding/ui/GearCard.svelte';
	import { RideSession, type RideRequest } from '$lib/contexts/riding/ui/ride-session.svelte';
	import type { IndoorControl, SportDescriptor } from '$lib/shared-kernel/sports';
	import type { CourseOption } from '$lib/activity';
	import {
		chooseCountdownBeep,
		chooseKeepScreenOn,
		countdownBeep,
		keepScreenOn,
		screenWake
	} from '$lib/contexts/riding/module';
	import { application, outdoor, selectedSport } from '$lib/composition';

	/** Store a chosen GPX file as a route for indoor course rides; it never leaves the device. */
	async function importRoute(xml: string) {
		const app = await outdoor();
		const imported = await app.importRoute({ id: crypto.randomUUID(), source: { xml } });
		return imported.ok ? ok({ id: imported.value.id, name: imported.value.name }) : imported;
	}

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

	let link = $derived(page.state.plannedSession);
	let workoutLink = $derived(page.state.workoutId);
	let prescription = $state.raw<CoachDecision['session']>(null);
	let checkingPlan = $state(false);
	let planError = $state('');
	/** The workout whose steps the cockpit runs: an opened workout or the planned session's. */
	let workoutId = $derived(workoutLink ?? prescription?.workoutId);
	let workoutName = $state('');
	/** The stored routes and own climbs on offer, and the choice: '' rides free, else `kind:id`. */
	let courses = $state.raw<CourseOption[]>([]);
	let coursesError = $state('');
	let courseChoice = $state('');
	let shiftingOn = $state(false);
	/** Shown only when shifting is on and no body weight was ever entered. */
	let weightNeeded = $state(false);
	let bodyWeight = $state('');
	/** Countdown beeps are opt-in; the context is created from the Start tap so it may play. */
	// Remembered on this device; a storage failure keeps beeps off and the checkbox still works.
	const remembered = countdownBeep()();
	let beep = $state(remembered.ok && remembered.value);
	/** A lit screen costs battery, so the wake lock is opt-in and remembered on this device. */
	const rememberedWake = keepScreenOn()();
	let keepAwake = $state(rememberedWake.ok && rememberedWake.value);

	let sport = $state(defaultSport);
	let selected = $derived(getSport(sport));
	let mode = $state<'indoor' | 'outdoor'>('indoor');
	/** A course is a free indoor ride on a sport whose trainer takes a slope. */
	let courseOffered = $derived(
		!workoutId &&
			!link &&
			mode === 'indoor' &&
			selected.ok &&
			selected.value.indoorControl.includes('slope')
	);
	/** Shifting needs a trainer that takes an ERG target, indoors and without a workout. */
	let shiftingOffered = $derived(
		!workoutId &&
			!link &&
			mode === 'indoor' &&
			selected.ok &&
			selected.value.indoorControl.includes('erg')
	);
	/** Ask for a body weight up front when shifting is chosen and none was ever entered. */
	async function checkShiftingWeight() {
		weightNeeded = false;
		if (!shiftingOn) return;
		const { shiftingMass } = await import('$lib/activity');
		const mass = await shiftingMass();
		if (session.disposed) return;
		if (!mass.ok) session.error = `Cannot read your weight: ${mass.error}`;
		else weightNeeded = mass.value === null;
	}
	/** Read the stored courses once they can be offered; the start form needs them, nothing else. */
	let coursesRead = false;
	$effect(() => {
		if (!courseOffered || coursesRead) return;
		coursesRead = true;
		void refreshCourses();
	});
	/** `route:<id>` or `climb:<id>` from the select; '' and anything else ride free. */
	function courseFrom(choice: string): { kind: 'route' | 'climb'; id: string } | null {
		const at = choice.indexOf(':');
		const kind = choice.slice(0, at);
		const id = choice.slice(at + 1);
		if (at <= 0 || !id) return null;
		return kind === 'route' || kind === 'climb' ? { kind, id } : null;
	}
	const gpsAvailable =
		typeof navigator !== 'undefined' &&
		isSecureContext &&
		!!navigator.geolocation;
	let simulate = $state(false);
	let threshold = $state('');
	// An emptied number field binds null, so null is "blank" for both fields.
	let hr = $state<number | null>(null);
	$effect(() => {
		setRideFocus(!!session.active && !session.showApp);
	});
	onDestroy(() => setRideFocus(false));
	beforeNavigate((navigation) => session.guard(navigation));
	let keepButton = $state<HTMLButtonElement>();
	$effect(() => {
		if (session.confirmDiscard) keepButton?.focus();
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
	// Prefill from the Athlete thresholds in effect today; edits here apply to this session only.
	let prefilled = $state(false);
	$effect(() => {
		if (!selected.ok) return;
		const descriptor = selected.value;
		threshold = '';
		hr = session.target = null;
		session.command = undefined;
		prefilled = false;
		void application()
			.then((app) => app.readCurrentThresholds(descriptor.id))
			.then((current) => {
				// A later sport change or typed value wins over a slow read.
				if (sport !== descriptor.id || threshold || hr !== null) return;
				if (!current.ok) {
					if (!session.disposed) session.error = current.error;
					return;
				}
				const { ftp, paceSeconds, hr: heart } = current.value.thresholds;
				const primary = descriptor.unit === 'pace' ? paceSeconds : ftp;
				if (primary !== undefined) {
					// Round before splitting so 269.6 s reads 4:30, never 4:60.
					const whole = Math.round(primary);
					threshold =
						descriptor.unit === 'pace'
							? `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
							: String(primary);
				}
				if (heart !== undefined && descriptor.outdoorSensors.includes('hr')) hr = heart;
				prefilled = primary !== undefined || hr !== null;
			})
			.catch((cause: unknown) => {
				// The fields stay blank and editable; say why they were not filled in.
				if (!session.disposed) session.error = `Cannot read your saved thresholds: ${String(cause)}`;
			});
	});
	// The map redraws once per reading tick; the cockpit keeps the line near 600 points
	// without reading the whole track each time.
	let mapPath = $derived.by(() => {
		void session.live.fixes;
		return session.active && mode === 'outdoor' ? session.active.path() : [];
	});
	let position = $derived.by(() => {
		void session.live.fixes;
		return mode === 'outdoor' && session.active ? session.active.where() : null;
	});
	// A pending start can outlive navigation; the session checks for that after each step.
	onDestroy(() => session.dispose());

	/** Read the routes and own climbs a course ride can follow; a failure is said, not hidden. */
	async function refreshCourses(select?: string) {
		const { listCourses } = await import('$lib/activity');
		const listed = await listCourses();
		if (session.disposed) return;
		if (!listed.ok) {
			coursesError = `Cannot list courses: ${listed.error}`;
			return;
		}
		coursesError = '';
		courses = listed.value;
		if (select) courseChoice = select;
	}

	async function checkPlannedSession(link: NonNullable<App.PageState['plannedSession']>) {
		const result = await (await application()).coachOverview();
		if (!result.ok) return result;
		const decision = result.value?.decision;
		if (decision?.planId !== link.planId || decision.session?.id !== link.plannedSessionId)
			return err("This session is no longer today's recommendation.");
		return ok(decision.session);
	}

	/** Rides a closed or killed tab left unsaved; offered until saved or discarded. */
	let interrupted = $state.raw<InterruptedRide[]>([]);
	let recoverable = $derived(
		interrupted.map((ride) => {
			const known = getSport(sportId(ride.session.sport));
			return {
				id: ride.session.id,
				label: known.ok ? known.value.label : String(ride.session.sport),
				started: ride.started,
				seconds: ride.samples.length,
				simulated: ride.simulated
			};
		})
	);
	onMount(() => {
		void import('$lib/activity')
			.then((capture) => capture.interruptedRides())
			.then((found) => {
				if (session.disposed) return;
				if (found.ok) interrupted = found.value;
				else session.error = found.error;
			})
			.catch((cause: unknown) => {
				if (!session.disposed) session.error = `Cannot look for unsaved rides: ${String(cause)}`;
			});
	});
	/** Save a recovered ride and open it, as a finished ride opens after its save. */
	async function recover(id: string) {
		const ride = interrupted.find((item) => item.session.id === id);
		if (!ride || session.busy) return;
		session.busy = true;
		session.error = session.status = '';
		try {
			const { saveInterruptedRide } = await import('$lib/activity');
			const saved = await saveInterruptedRide(ride);
			if (!saved.ok) session.error = saved.error;
			else if (!session.disposed) await openActivity(saved.value, sportId(ride.session.sport));
		} catch (reason) {
			session.error = `Cannot save the unsaved ride: ${String(reason)}`;
		} finally {
			session.busy = false;
		}
	}
	/** Drop a recovered ride the rider confirmed discarding. */
	async function dropInterrupted(id: string) {
		if (session.busy) return;
		session.busy = true;
		session.error = session.status = '';
		try {
			const { discardInterruptedRide } = await import('$lib/activity');
			const dropped = await discardInterruptedRide(id);
			if (!dropped.ok) session.error = dropped.error;
			else interrupted = interrupted.filter((ride) => ride.session.id !== id);
		} catch (reason) {
			session.error = `Cannot discard the unsaved ride: ${String(reason)}`;
		} finally {
			session.busy = false;
		}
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

	/**
	 * Validate optional calibration before starting any device or GPS work. Load the
	 * capture module only on submit, keeping permission requests behind a deliberate action.
	 */
	function start(event: SubmitEvent) {
		event.preventDefault();
		if (!selected.ok || session.busy || (link && (!prescription || planError))) return;
		session.error = session.status = '';
		if (mode === 'outdoor' && !gpsAvailable) {
			session.error = GPS_UNAVAILABLE;
			return;
		}
		// Create audio inside the gesture, before any await, or the browser keeps it suspended.
		if (beep && workoutId && mode === 'indoor' && !session.audio) {
			try {
				session.audio = new AudioContext();
			} catch (cause) {
				session.error = `Sound is unavailable here: ${String(cause)}`;
				return;
			}
		}
		const descriptor = selected.value;
		const pace = descriptor.unit === 'pace';
		const parts = /^(\d+):([0-5]\d)$/.exec(threshold);
		const value = pace
			? parts
				? Number(parts[1]) * 60 + Number(parts[2])
				: NaN
			: Number(threshold);
		if (threshold && (!Number.isFinite(value) || value <= 0)) {
			session.error = pace ? 'Enter a positive pace as m:ss.' : 'Enter a positive FTP in watts.';
			return;
		}
		void session.start(() => prepare(descriptor, pace, value));
	}

	/**
	 * Read and check everything a start needs before any device or GPS work: the planned
	 * session, the workout steps, the course and the shifting weight. Null stays on the form.
	 */
	async function prepare(
		descriptor: SportDescriptor,
		pace: boolean,
		value: number
	): Promise<RideRequest | null> {
		const ftp = threshold && !pace ? value : null;
		const plannedSession = link;
		if (plannedSession) {
			const result = await checkPlannedSession(plannedSession);
			if (session.disposed) return null;
			if (
				!result.ok ||
				result.value.workoutId !== prescription?.workoutId ||
				result.value.minutes !== prescription.minutes ||
				sportId(result.value.sport) !== sport
			) {
				planError = result.ok ? 'The planned workout has changed.' : result.error;
				return null;
			}
		}
		const { loadCourse, loadWorkoutPlan } = await import('$lib/activity');
		if (session.disposed) return null;
		// Resolve the workout before any device or GPS work. If it cannot be read, the ride
		// still records, as it did before steps ran, and the cockpit says the steps are off.
		// Outdoors there is no trainer to set, so the steps run only indoors.
		const plan = workoutId && mode === 'indoor' ? await loadWorkoutPlan(workoutId, ftp) : undefined;
		if (session.disposed) return null;
		// A chosen course must load before any device work; a refused one does not start.
		const chosen = courseOffered ? courseFrom(courseChoice) : null;
		const profile = chosen ? await loadCourse(chosen) : null;
		if (session.disposed) return null;
		if (profile && !profile.ok) {
			session.error = `Cannot ride this course: ${profile.error} Choose another course or ride free.`;
			return null;
		}
		// Shifting needs rider plus bike mass before the ride starts; a typed weight is saved first.
		let mass: number | null = null;
		if (shiftingOffered && shiftingOn) {
			const { saveBodyWeight, shiftingMass } = await import('$lib/activity');
			if (weightNeeded) {
				const kg = Number(bodyWeight.trim().replace(',', '.'));
				if (!bodyWeight.trim() || !Number.isFinite(kg)) {
					session.error =
						'Enter your body weight in kg to shift virtual gears, or turn shifting off.';
					return null;
				}
				const saved = await saveBodyWeight(sport, kg);
				if (session.disposed) return null;
				if (!saved.ok) {
					session.error = `Cannot save your body weight: ${saved.error}`;
					return null;
				}
			}
			const read = await shiftingMass();
			if (session.disposed) return null;
			if (!read.ok || read.value === null) {
				session.error = read.ok
					? 'Enter your body weight in kg to shift virtual gears, or turn shifting off.'
					: `Cannot read your weight: ${read.error}`;
				weightNeeded = read.ok;
				return null;
			}
			weightNeeded = false;
			mass = read.value;
		}
		return {
			sport,
			mode,
			simulate,
			// Omit blank thresholds: the load chain can fall back, but must never infer them.
			thresholds: {
				...(threshold && (pace ? { paceSeconds: value } : { ftp: value })),
				...(hr !== null && { hr })
			},
			ftp,
			plannedSession,
			plan,
			course: profile?.ok ? profile.value : null,
			mass,
			keepAwake,
			resistance: descriptor.indoorControl.includes('resistance')
		};
	}
</script>

<svelte:window onkeydown={(event) => session.key(event)} />

{#if selected.ok}
	{@const descriptor = selected.value}
	{@const pace = descriptor.unit === 'pace'}
	<!-- During a session the cockpit fills the screen; the heading stays for screen readers. -->
	<h1 class:visually-hidden={!!session.active}>{descriptor.label} cockpit</h1>
	{#if checkingPlan}
		<p role="status">Checking your planned session...</p>
	{:else if planError}
		<p role="alert">Couldn't start the planned session. {planError}</p>
		<a href={resolve('/coach')}>Return to Coach</a>
	{:else if !session.active}
		<InterruptedRides
			rides={recoverable}
			busy={session.busy}
			onsave={(id) => void recover(id)}
			ondiscard={(id) => void dropInterrupted(id)}
		/>
		{#if prescription}
			<p>
				Planned session: {prescription.minutes} minutes ({workoutName || prescription.workoutId}).
			</p>
		{/if}
		{#if workoutId}
			<p>
				{workoutName ? `${workoutName}: the` : 'The'} cockpit runs each step and sets the trainer in ERG
				mode. {pace
					? ''
					: 'Enter your FTP below for watt targets; without it, targets stay in % FTP and you set the resistance.'}
			</p>
			{#if mode === 'outdoor'}<p>
					Outdoors the cockpit records the ride without running the steps.
				</p>{/if}
		{/if}
		<form onsubmit={start}>
			<fieldset disabled={session.busy}>
				<div class="training-fields">
					{#if !link}<SportPicker bind:value={sport} />{/if}
					<label>
						Location
						<select bind:value={mode}>
							<option value="indoor">Indoor</option>
							{#if descriptor.outdoorSensors.includes('gps')}<option value="outdoor">
									Outdoor GPS
								</option>{/if}
						</select>
					</label>
					{#if !link}<label>
							Sensor source
							<select bind:value={simulate}>
								<option value={false}>Connected devices</option>
								<option value={true}>Simulator</option>
							</select>
						</label>{/if}
				</div>
				{#if simulate}
					<p>Simulated readings will be saved as a simulated activity.</p>
				{:else}
					<ConnectAnyButton />
					<p>
						Connected devices also show in <a href={resolve('/settings')}>Settings</a>, where you
						can choose a type by hand.
					</p>
				{/if}
				<details class="thresholds">
					<summary>Optional load thresholds</summary>
					<p>Use measured values for this sport. Leave unknown thresholds blank.</p>
					{#if prefilled}<p>
							Filled in from your thresholds on <a href={resolve('/athlete')}>Athlete</a>. Changes
							here apply to this session only.
						</p>{/if}
					<div class="training-fields">
						<label>
							{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
							<input bind:value={threshold} placeholder={pace ? 'm:ss' : 'Watts'} />
						</label>
						<label>Threshold heart rate (bpm)<input type="number" min="1" bind:value={hr} /></label>
					</div>
				</details>
				{#if courseOffered}
					<div class="training-fields">
						<label>
							Course
							<select bind:value={courseChoice}>
								<option value="">Free ride</option>
								{#if courses.some((c) => c.source.kind === 'route')}<optgroup label="Routes">
										{#each courses.filter((c) => c.source.kind === 'route') as c (c.source.id)}
											<option value={`route:${c.source.id}`}>{c.name}</option>
										{/each}
									</optgroup>{/if}
								{#if courses.some((c) => c.source.kind === 'climb')}<optgroup label="Your climbs">
										{#each courses.filter((c) => c.source.kind === 'climb') as c (c.source.id)}
											<option value={`climb:${c.source.id}`}>
												{c.name}{c.lengthM === null ? '' : ` · ${(c.lengthM / 1000).toFixed(1)} km`}
											</option>
										{/each}
									</optgroup>{/if}
							</select>
						</label>
					</div>
					<p class="hint">
						A course sets the trainer's slope from its profile as your trainer's speed moves you
						along. Only climbs you rode have an elevation profile to follow.
					</p>
					{#if coursesError}<p role="alert">{coursesError}</p>{/if}
					<GpxRouteImport
						{importRoute}
						onimported={(route) => refreshCourses(`route:${route.id}`)}
					/>
				{/if}
				{#if shiftingOffered}
					<label class="check">
						<input
							type="checkbox"
							bind:checked={shiftingOn}
							onchange={() => void checkShiftingWeight()}
						/>
						Virtual shifting
					</label>
					<p class="hint">
						Your trainer holds the power your cadence and gear would take on the road, on the
						course's grade or on the flat. Weight is your body weight plus the bike from Settings.
					</p>
					{#if shiftingOn && weightNeeded}
						<label>
							Body weight (kg)
							<input
								bind:value={bodyWeight}
								inputmode="decimal"
								autocomplete="off"
								placeholder="kg"
							/>
						</label>
						<p class="hint">Saved on this device as today's entry on Athlete.</p>
					{/if}
				{/if}
				{#if workoutId && mode === 'indoor'}
					<label class="check">
						<input
							type="checkbox"
							bind:checked={beep}
							onchange={() => {
								const saved = chooseCountdownBeep()(beep);
								if (!saved.ok) session.error = saved.error;
							}}
						/>
						Beep 3 seconds before each step change
					</label>
				{/if}
				<label class="check">
					<input
						type="checkbox"
						bind:checked={keepAwake}
						onchange={() => {
							const saved = chooseKeepScreenOn()(keepAwake);
							if (!saved.ok) session.error = saved.error;
						}}
					/>
					Keep the screen on during the ride (uses more battery)
				</label>
				{#if mode === 'outdoor'}<p>
						Starting requests location access and stores the track on this device.
					</p>{/if}
				{#if mode === 'outdoor' && !gpsAvailable}<p role="alert">
						{GPS_UNAVAILABLE}
					</p>{/if}
				<button disabled={session.busy || (mode === 'outdoor' && !gpsAvailable)}>
					{mode === 'outdoor' ? 'Start with GPS' : 'Start session'}
				</button>
			</fieldset>
		</form>
	{:else}
		{@const live = session.live}
		{@const stopped = session.stopped}
		{@const busy = session.busy}
		<section class="ride" aria-label="Live ride">
			<div class="ride-top">
				<div class="ride-meta">
					<!-- Announce state changes only; the clock below is not a live region. -->
					<p class="state" role="status">
						{stopped
							? 'Stopped'
							: session.gpsHeld
								? 'GPS paused'
								: live.paused
									? 'Auto-paused'
									: 'Recording'}
					</p>
					{#if simulate}<p class="tag">Simulated</p>{/if}
					<p class="tag">On this device only</p>
				</div>
				<div class="top-actions">
					<button
						class="secondary"
						aria-pressed={session.showApp}
						onclick={() => (session.showApp = !session.showApp)}
						title={session.showApp ? 'Hide the app navigation' : 'Show the app navigation'}
					>
						{session.showApp ? 'Focus' : 'App'}
					</button>
					{#if !simulate}
						<button
							class="secondary"
							aria-expanded={session.showDevices}
							aria-controls="cockpit-devices"
							onclick={() => (session.showDevices = !session.showDevices)}
						>
							Devices
						</button>
					{/if}
				</div>
			</div>
			{#if session.showDevices && !simulate}
				<div class="devices" id="cockpit-devices">
					<ConnectAnyButton />
					<p class="hint">A device that drops out reconnects by itself; add another one here.</p>
				</div>
			{/if}
			{#if session.workoutNotice}<p class="hint">{session.workoutNotice}</p>{/if}

			<!-- A figure as its number with a smaller unit; the text still reads "90 rpm". -->
			{#snippet figure(text: string)}
				{@const space = text.indexOf(' ')}
				{#if space < 0}{text}{:else}{text.slice(0, space)}<span class="unit"
						>{text.slice(space)}</span
					>{/if}
			{/snippet}
			{#snippet stats()}
				<dl class="ride-stats">
					<div>
						<dt>Cadence</dt>
						<dd>{@render figure(reading(live.sample?.cadence ?? null, pace ? 'spm' : 'rpm'))}</dd>
					</div>
					<div>
						<dt>Heart rate</dt>
						<dd>{@render figure(reading(live.sample?.hr ?? null, 'bpm'))}</dd>
					</div>
					<div>
						<dt>Elapsed</dt>
						<dd>{elapsed(live.seconds)}</dd>
					</div>
				</dl>
			{/snippet}
			<!-- Figures a rider rarely needs mid-interval: below the workout, in the live card without one. -->
			{#snippet more()}
				<dl class="ride-stats">
					<div>
						<dt>Distance</dt>
						<dd>{@render figure(kilometres(session.totals.distanceM))}</dd>
					</div>
					<div>
						<dt>Speed</dt>
						<dd>{@render figure(speedLabel(live.sample?.speedMps))}</dd>
					</div>
					{#if !pace}
						<div>
							<dt>Energy</dt>
							<dd>{@render figure(kilojoules(session.totals.energyJ))}</dd>
						</div>
					{/if}
					{#if mode === 'outdoor'}
						<div>
							<dt>GPS</dt>
							<dd>{@render figure(`${live.fixes} fixes`)}</dd>
						</div>
					{/if}
				</dl>
			{/snippet}
			<!-- The manual target between − and +: one tap or key sends one step. -->
			{#snippet manualTarget(control: IndoorControl)}
				{@const size = `${stepSize(control)} ${CONTROL_UNITS[control]}`}
				{@const target = session.target}
				<TargetCard
					label={`Target · ${CONTROL_UNITS[control]}`}
					value={target === null ? '--' : String(target)}
					less={{
						label: `−${size}`,
						keys: '-',
						disabled: busy || target === null,
						onclick: () => session.step(-1)
					}}
					more={{
						label: `+${size}`,
						keys: '+',
						disabled: busy || target === null,
						onclick: () => session.step(1)
					}}
				>
					<p class="hint">
						{target === null
							? 'Apply a first value, then step it here.'
							: `${size} per tap or − + key`}
					</p>
				</TargetCard>
			{/snippet}

			{#if session.workoutShown && session.workout && session.snapshot}
				<WorkoutPanel
					controller={session.workout}
					snapshot={session.snapshot}
					steps={session.steps}
					power={live.sample?.power ?? null}
					speedMps={live.sample?.speedMps ?? null}
					ftp={session.ftp}
					unit={descriptor.unit === 'pace' ? 'pace' : 'watts'}
					name={workoutName}
					audio={session.audio}
					{stats}
					onerg={(on) => {
						if (on) session.status = '';
						else session.manualResistance();
					}}
				>
					{#snippet finish()}
						<button
							class="finish quiet"
							disabled={busy || !live.seconds}
							onclick={() => session.save()}
						>
							Finish and save
						</button>
					{/snippet}
				</WorkoutPanel>
				<div class="panel">{@render more()}</div>
			{:else}
				{@const power = live.sample?.power ?? null}
				{@const zone = pace ? null : powerZone(power, session.ftp)}
				<LivePower
					label={pace ? 'Pace' : 'Power'}
					unit={pace ? 'min/km' : 'W'}
					value={pace
						? formatPace(live.sample?.speedMps ? 1000 / live.sample.speedMps : null).replace(
								/ min\/km$/,
								''
							)
						: power === null
							? '--'
							: String(power)}
					waiting={stopped
						? null
						: pace
							? live.sample?.speedMps == null
								? 'Waiting for speed'
								: null
							: power === null
								? 'Waiting for power'
								: null}
					zone={zone === null ? null : { number: zone, label: powerZoneLabel(power, session.ftp)! }}
					zoneAt={pace ? null : zoneBarPosition(power, session.ftp)}
					bar={!pace && session.ftp !== null}
				>
					{#snippet target()}
						{#if session.course && session.courseSnapshot && !stopped}<CourseCard
								snapshot={session.courseSnapshot}
								points={session.coursePoints}
								onharder={() => {
									const changed = session.course?.harder();
									if (changed && !changed.ok) session.error = changed.error;
								}}
								oneasier={() => {
									const changed = session.course?.easier();
									if (changed && !changed.ok) session.error = changed.error;
								}}
							/>{/if}
						{#if mode === 'indoor' && session.command && !stopped && session.manual}{@render manualTarget(
								session.command
							)}{/if}
						{#if session.controllerNotice && !stopped}<p class="hint" role="status">
								{session.controllerNotice}
							</p>{/if}
						{#if session.shifting && session.shiftingSnapshot && !stopped}<GearCard
								snapshot={session.shiftingSnapshot}
								onshift={(by) => session.shifting?.shift(by)}
							/>{/if}
					{/snippet}
					{@render stats()}
					{@render more()}
				</LivePower>
			{/if}
			{#if mode === 'outdoor' && !stopped}
				<div class="panel">
					<div class="training-fields">
						<button
							class="secondary"
							disabled={busy || session.gpsHeld}
							onclick={() => session.hold()}>Pause GPS</button
						>
						<button
							class="secondary"
							disabled={busy || !session.gpsHeld}
							onclick={() => session.resume()}>Resume GPS</button
						>
					</div>
					<MapPane path={mapPath} {position} {tiles} label="Live map of the recording" />
				</div>
			{/if}
			{#if mode === 'indoor' && descriptor.indoorControl.length && !stopped && session.manual}
				<div class="panel">
					<div class="control-row">
						<label>
							Control
							<select bind:value={session.command} onchange={() => (session.target = null)}>
								<option value={undefined}>Select control</option>
								{#each descriptor.indoorControl as key (key)}<option value={key}>
										{CONTROL_LABELS[key]}
									</option>{/each}
							</select>
						</label>
						<label>Target<input type="number" step="any" bind:value={session.target} /></label>
						<button
							class="secondary"
							disabled={busy || !session.command || session.target === null}
							onclick={() => session.apply()}
						>
							Apply target
						</button>
					</div>
					<!-- Without a workout the stepper sits in the live card; with one, here. -->
					{#if session.command && session.workoutShown}{@render manualTarget(
							session.command
						)}{/if}
					{#if session.status}<p role="status">{session.status}</p>{/if}
				</div>
			{/if}
			<div class="ride-actions" class:dock={!session.workoutShown}>
				{#if session.confirmDiscard}
					<div class="confirm" role="group" aria-label="Confirm discard">
						<p>
							{session.leavingTo
								? 'Leaving the cockpit discards this recording. Nothing has been saved. Save it first to keep it.'
								: 'Discard this recording? Nothing has been saved.'}
						</p>
						<button class="danger" onclick={() => session.discard()}>
							{session.leavingTo ? 'Discard and leave' : 'Yes, discard'}
						</button>
						<button
							class="secondary"
							bind:this={keepButton}
							onclick={() => session.keepRecording()}
						>
							Keep recording
						</button>
					</div>
				{:else}
					<!-- With a workout running, Finish sits in its control dock. -->
					{#if !session.workoutShown}
						<button
							class="finish"
							disabled={busy || !live.seconds || (mode === 'outdoor' && !live.fixes)}
							onclick={() => session.save()}
						>
							{stopped ? 'Retry save' : 'Finish and save'}
						</button>
					{/if}
					<button
						class="secondary"
						disabled={busy}
						onclick={() => (session.confirmDiscard = true)}
					>
						Discard session
					</button>
				{/if}
			</div>
			{#if session.error}<p role="alert">{session.error}</p>{/if}
			{#if session.error && mode === 'outdoor' && gpsHelp(session.error, true)}<p class="help">
					{gpsHelp(session.error, true)}
				</p>{/if}
		</section>
	{/if}
{:else}<p role="alert">{selected.error}</p>{/if}
{#if session.error && !session.active}<p role="alert">{session.error}</p>{/if}
{#if session.error && !session.active && mode === 'outdoor' && gpsHelp(session.error)}<p>
		{gpsHelp(session.error)}
	</p>{/if}

<style>
	fieldset {
		border: 0;
		min-width: 0;
		padding: 0;
		margin: 0;
	}
	.thresholds summary {
		min-height: 48px;
		display: flex;
		align-items: center;
		cursor: pointer;
		font-weight: 600;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3rem;
	}
	.check input {
		min-height: 1.5rem;
		min-width: 1.5rem;
	}
	/* Workout-time screen (DESIGN.md rule 4): the chosen scheme's colours, AA in every scheme. */
	.ride {
		/* Condensed figures where the phone has them (Roboto Condensed on Android); no download. */
		--cockpit-figures:
			'Barlow Condensed', 'Roboto Condensed', sans-serif-condensed, 'Arial Narrow', system-ui,
			sans-serif;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		color: var(--color-text);
		margin-block: 0 1rem;
	}
	.ride button,
	.ride select,
	.ride input {
		min-height: 3rem;
		min-width: 3rem;
		font-size: 1.125rem;
	}
	.ride button {
		border-radius: 999px;
		background: var(--action);
		color: var(--color-on-action);
	}
	.ride button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.ride .secondary {
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border-color: var(--color-control-border);
	}
	.ride .danger {
		background: var(--color-surface);
		color: var(--color-danger);
		border-color: var(--color-danger);
	}
	.ride select,
	.ride input {
		background: var(--color-surface);
		color: var(--color-text);
		border-color: var(--color-control-border);
	}
	.ride p {
		margin: 0;
	}
	/* One row: the status and tags wrap among themselves, the buttons stay beside them. */
	.ride-top {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.ride-meta {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.75rem;
	}
	/* Control, value and Apply side by side, so the trainer controls take one row. */
	.control-row {
		display: grid;
		grid-template-columns: minmax(7rem, 1fr) minmax(0, 4.5rem) auto;
		align-items: end;
		gap: 0.5rem;
	}
	.control-row label {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.control-row button {
		padding-inline: 0.9rem;
	}
	.ride-top .state {
		font-size: 1rem;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.top-actions {
		display: flex;
		gap: 0.5rem;
		margin-left: auto;
	}
	.top-actions button {
		padding-inline: 1.1rem;
	}
	.devices,
	.panel {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem clamp(0.875rem, 3.5vw, 1.25rem);
		border: 1px solid var(--color-border);
		border-radius: 1.25rem;
		background: var(--color-surface);
	}
	.tag,
	.hint,
	.ride dt,
	.unit {
		color: var(--color-muted);
	}
	/* Ride figures: three columns split by rules, the number large and its unit beside it. */
	.ride-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem 0;
		margin: 0;
		padding-top: 0.5rem;
		border-top: 1px solid var(--color-border);
		font-variant-numeric: tabular-nums;
	}
	.ride-stats div {
		min-width: 0;
		padding-inline: 0.75rem;
		border-left: 1px solid var(--color-border);
	}
	/* The second row of figures, or figures alone in a panel, need no rule above them. */
	.ride-stats + .ride-stats,
	.panel > .ride-stats {
		padding-top: 0;
		border-top: 0;
	}
	.ride-stats div:nth-child(3n + 1) {
		padding-left: 0;
		border-left: 0;
	}
	.ride-stats dt {
		font-weight: 700;
		white-space: nowrap;
	}
	.ride-stats dd {
		margin: 0;
		font-family: var(--cockpit-figures);
		font-size: clamp(1.5rem, min(7vw, 4dvh), 2.5rem);
		font-style: italic;
		font-weight: 800;
		line-height: 1.1;
		overflow-wrap: anywhere;
	}
	.ride-stats .unit {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-style: normal;
		font-weight: 500;
	}
	.ride-actions,
	.confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	/* Without a workout, Finish and Discard sit in the same dock the workout uses. */
	.ride-actions.dock {
		padding: 0.5rem;
		border: 1px solid var(--color-border);
		border-radius: 2rem;
		background: var(--color-surface);
	}
	.ride-actions > button {
		flex: 1 1 8rem;
	}
	.ride .finish {
		flex: 3 1 12rem;
		min-height: 3.5rem;
		font-size: 1.25rem;
		font-weight: 750;
	}
	/* In the workout dock Pause is the bold action; Finish stays a step quieter. */
	.ride .finish.quiet {
		font-size: 1rem;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border: 1px solid var(--color-control-border);
	}
	.confirm p {
		flex: 1 1 100%;
		font-weight: 700;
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
