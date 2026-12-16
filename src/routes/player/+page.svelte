<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import { defaultSport, getSport, sportId, type IndoorControl } from '$lib/shared-kernel/sports';
	import { err, ok } from '$lib/shared-kernel/types';
	import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import { gpsHelp } from '$lib/contexts/app-shell/ui/permission-help';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import {
		elapsed,
		stepKey,
		stepSize,
		stepTarget,
		type StepDirection
	} from '$lib/contexts/riding/ui/cockpit';
	import type { Cockpit, InterruptedRide, LiveReading } from '$lib/activity';
	import WorkoutPanel from '$lib/contexts/riding/ui/WorkoutPanel.svelte';
	import InterruptedRides from '$lib/contexts/riding/ui/InterruptedRides.svelte';
	import {
		chooseCountdownBeep,
		chooseKeepScreenOn,
		countdownBeep,
		keepScreenOn,
		screenWake
	} from '$lib/contexts/riding/module';
	import {
		MANUAL_RESISTANCE,
		type RunStep,
		type WorkoutController,
		type WorkoutSnapshot
	} from '$lib/contexts/riding/application/use-cases/RunWorkout';
	import { application, selectedSport } from '$lib/composition';

	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();

	let link = $derived(page.state.plannedSession);
	let workoutLink = $derived(page.state.workoutId);
	let prescription = $state.raw<CoachDecision['session']>(null);
	let checkingPlan = $state(false);
	let planError = $state('');
	/** The workout whose steps the cockpit runs: an opened workout or the planned session's. */
	let workoutId = $derived(workoutLink ?? prescription?.workoutId);
	let workoutName = $state('');
	let workout = $state.raw<WorkoutController>();
	let snapshot = $state.raw<WorkoutSnapshot>();
	let steps = $state.raw<readonly RunStep[]>([]);
	/** With ERG on the workout drives the trainer; the manual controls return when it is off. */
	let manual = $derived(!workout || !snapshot?.view.erg);
	/** Countdown beeps are opt-in; the context is created from the Start tap so it may play. */
	// Remembered on this device; a storage failure keeps beeps off and the checkbox still works.
	const remembered = countdownBeep()();
	let beep = $state(remembered.ok && remembered.value);
	/** A lit screen costs battery, so the wake lock is opt-in and remembered on this device. */
	const rememberedWake = keepScreenOn()();
	let keepAwake = $state(rememberedWake.ok && rememberedWake.value);
	let wake: { release(): void } | undefined;
	function releaseScreen() {
		wake?.release();
		wake = undefined;
	}
	/** Hold the screen for this cockpit; a refusal is reported and the ride records on. */
	async function holdScreen(cockpit: Cockpit) {
		const held = await screenWake().hold((message) => {
			if (!disposed) error = message;
		});
		if (!held.ok) {
			if (!disposed && active === cockpit) error = held.error;
			return;
		}
		if (disposed || active !== cockpit || stopped) held.value.release();
		else wake = held.value;
	}
	/** Why a linked workout is not running; the ride still records. */
	let workoutNotice = $state('');
	let audio = $state.raw<AudioContext>();
	function closeAudio() {
		void audio?.close().catch(() => {});
		audio = undefined;
	}

	let sport = $state(defaultSport);
	let selected = $derived(getSport(sport));
	let mode = $state<'indoor' | 'outdoor'>('indoor');
	let simulate = $state(false);
	let threshold = $state('');
	let hr = $state<number>();
	let command = $state<IndoorControl>();
	let target = $state<number>();
	// Only the latest snapshot is reactive. The recorder keeps the growing sample and GPS buffers.
	let live = $state.raw<LiveReading>({ seconds: 0, paused: false, fixes: 0 });
	let active = $state.raw<Cockpit>();
	// A stopped recorder is retained for save retries, but must no longer accept control changes.
	let busy = $state(false),
		stopped = $state(false),
		gpsHeld = $state(false),
		error = $state(''),
		status = $state('');
	// Discarding drops unsaved data, so it takes a second, deliberate tap.
	let confirmDiscard = $state(false);
	/** Where the rider tried to go mid-ride; confirming the discard continues there. */
	let leavingTo = $state.raw<URL | null>(null);
	/** Set once the recording is committed, so opening the saved activity is never held. */
	let committed = false;
	// Leaving the page releases the cockpit, which drops every unsaved second. Hold any
	// navigation while a recording exists: in-app links, back and forward ask through the
	// discard confirmation; closing or reloading the tab gets the browser's leave prompt.
	beforeNavigate(({ cancel, type, to }) => {
		if (!active || committed) return;
		cancel();
		if (type === 'leave' || !to) return;
		leavingTo = to.url;
		confirmDiscard = true;
	});
	let keepButton = $state<HTMLButtonElement>();
	$effect(() => {
		if (confirmDiscard) keepButton?.focus();
	});
	let disposed = false;
	$effect(() => {
		const id = workoutId;
		if (!id) return;
		void application()
			.then((app) => app.get(id))
			.then((result) => {
				if (!result.ok || id !== workoutId) return;
				workoutName = result.value.name;
				if (workoutLink) sport = sportId(result.value.sport);
			})
			.catch((cause: unknown) => {
				if (!disposed) error = `Cannot read the workout: ${String(cause)}`;
			});
	});
	// Thresholds and commands belong to one sport. Never reinterpret watts as pace on selection.
	// Prefill from the Athlete thresholds in effect today; edits here apply to this session only.
	let prefilled = $state(false);
	$effect(() => {
		if (!selected.ok) return;
		const descriptor = selected.value;
		threshold = '';
		hr = command = target = undefined;
		prefilled = false;
		void application()
			.then((app) => app.readCurrentThresholds(descriptor.id))
			.then((current) => {
				// A later sport change or typed value wins over a slow read.
				if (!current.ok || sport !== descriptor.id || threshold || hr !== undefined) return;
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
				prefilled = primary !== undefined || hr !== undefined;
			})
			.catch((cause: unknown) => {
				// The fields stay blank and editable; say why they were not filled in.
				if (!disposed) error = `Cannot read your saved thresholds: ${String(cause)}`;
			});
	});
	// The map redraws once per reading tick; the cockpit keeps the line near 600 points
	// without reading the whole track each time.
	let mapPath = $derived.by(() => {
		void live.fixes;
		return active && mode === 'outdoor' ? active.path() : [];
	});
	let position = $derived.by(() => {
		void live.fixes;
		return mode === 'outdoor' && active ? active.where() : null;
	});
	const labels = {
		erg: 'ERG (W)',
		resistance: 'Resistance (%)',
		slope: 'Slope (%)',
		speed: 'Speed (km/h)',
		incline: 'Incline (%)'
	};
	const units = { erg: 'W', resistance: '%', slope: '%', speed: 'km/h', incline: '%' };
	// A pending start can outlive navigation. Also check disposed after acquiring resources.
	onDestroy(() => {
		disposed = true;
		workout?.stop();
		active?.stop();
		closeAudio();
		releaseScreen();
	});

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
				if (disposed) return;
				if (found.ok) interrupted = found.value;
				else error = found.error;
			})
			.catch((cause: unknown) => {
				if (!disposed) error = `Cannot look for unsaved rides: ${String(cause)}`;
			});
	});
	/** Save a recovered ride and open it, as a finished ride opens after its save. */
	async function recover(id: string) {
		const ride = interrupted.find((item) => item.session.id === id);
		if (!ride || busy) return;
		busy = true;
		error = status = '';
		try {
			const { saveInterruptedRide } = await import('$lib/activity');
			const saved = await saveInterruptedRide(ride);
			if (!saved.ok) error = saved.error;
			else if (!disposed) {
				selectedSport.id = sportId(ride.session.sport);
				await goto(resolve('/activity/[id]', { id: saved.value }));
			}
		} catch (reason) {
			error = `Cannot save the unsaved ride: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Drop a recovered ride the rider confirmed discarding. */
	async function dropInterrupted(id: string) {
		if (busy) return;
		busy = true;
		error = status = '';
		try {
			const { discardInterruptedRide } = await import('$lib/activity');
			const dropped = await discardInterruptedRide(id);
			if (!dropped.ok) error = dropped.error;
			else interrupted = interrupted.filter((ride) => ride.session.id !== id);
		} catch (reason) {
			error = `Cannot discard the unsaved ride: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		if (!link) return;
		checkingPlan = true;
		void checkPlannedSession(link)
			.then((result) => {
				if (disposed) return;
				if (!result.ok) planError = result.error;
				else {
					prescription = result.value;
					sport = sportId(result.value.sport);
				}
			})
			.catch((cause: unknown) => {
				if (!disposed) planError = String(cause);
			})
			.finally(() => {
				if (!disposed) checkingPlan = false;
			});
	});

	/**
	 * Validate optional calibration before starting any device or GPS work. Load the
	 * capture module only on submit, keeping permission requests behind a deliberate action.
	 */
	async function start(event: SubmitEvent) {
		event.preventDefault();
		if (!selected.ok || busy || (link && (!prescription || planError))) return;
		error = status = '';
		// Create audio inside the gesture, before any await, or the browser keeps it suspended.
		if (beep && workoutId && mode === 'indoor' && !audio) {
			try {
				audio = new AudioContext();
			} catch (cause) {
				error = `Sound is unavailable here: ${String(cause)}`;
				return;
			}
		}
		const pace = selected.value.unit === 'pace';
		const parts = /^(\d+):([0-5]\d)$/.exec(threshold);
		const value = pace
			? parts
				? Number(parts[1]) * 60 + Number(parts[2])
				: NaN
			: Number(threshold);
		if (threshold && (!Number.isFinite(value) || value <= 0)) {
			error = pace ? 'Enter a positive pace as m:ss.' : 'Enter a positive FTP in watts.';
			return;
		}
		busy = true;
		try {
			const plannedSession = link;
			if (plannedSession) {
				const result = await checkPlannedSession(plannedSession);
				if (disposed) return;
				if (
					!result.ok ||
					result.value.workoutId !== prescription?.workoutId ||
					result.value.minutes !== prescription.minutes ||
					sportId(result.value.sport) !== sport
				) {
					planError = result.ok ? 'The planned workout has changed.' : result.error;
					return;
				}
			}
			const { beginActivity, loadWorkoutPlan, runWorkout } = await import('$lib/activity');
			if (disposed) return;
			// Resolve the workout before any device or GPS work. If it cannot be read, the ride
			// still records, as it did before steps ran, and the cockpit says the steps are off.
			// Outdoors there is no trainer to set, so the steps run only indoors.
			const plan =
				workoutId && mode === 'indoor'
					? await loadWorkoutPlan(workoutId, threshold && !pace ? value : null)
					: undefined;
			if (disposed) return;
			workoutNotice = plan && !plan.ok ? `Recording without workout steps: ${plan.error}` : '';
			const result = await beginActivity(
				sport,
				mode,
				simulate,
				{
					// Omit blank thresholds: the load chain can fall back, but must never infer them.
					...(threshold && (pace ? { paceSeconds: value } : { ftp: value })),
					...(hr !== undefined && { hr })
				},
				(next) => {
					live = next;
				},
				(message) => (error = message),
				// A refused location ends the ride unsaved; the start form shows why and what works.
				(message) => {
					if (disposed) return;
					discard();
					error = message;
				},
				plannedSession
			);
			if (!result.ok) error = result.error;
			else if (disposed) result.value.stop();
			else {
				active = result.value;
				if (keepAwake) void holdScreen(result.value);
				if (plan?.ok) {
					const run = runWorkout(result.value, plan.value, (next) => (snapshot = next));
					if (!run.ok) workoutNotice = `Recording without workout steps: ${run.error}`;
					else {
						steps = plan.value.steps;
						workout = run.value;
						// Without watts the workout cannot drive the trainer; the rider sets resistance.
						if (!run.value.snapshot().view.erg) manualResistance();
					}
				}
			}
		} catch (reason) {
			error = `Cannot start: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Stop once, retain unsaved data on failure, and open the recording only after commit. */
	async function save() {
		if (!active || busy) return;
		busy = stopped = true;
		error = status = '';
		workout?.stop();
		// The ride is over; a save retry does not need a lit screen.
		releaseScreen();
		try {
			const saved = await active.save();
			if (!saved.ok) error = saved.error;
			else if (!disposed) {
				committed = true;
				selectedSport.id = sport;
				await goto(resolve('/activity/[id]', { id: saved.value }));
			}
		} catch (reason) {
			error = `Cannot open saved activity: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Report command acceptance, not attainment: actual measured output still comes from sensors. */
	async function apply() {
		if (!active || !command || target === undefined || busy) return;
		busy = true;
		error = status = '';
		try {
			const result = await active.control(command, target);
			if (!result.ok) error = result.error;
			else status = `Accepted: ${labels[command]} ${target}`;
		} catch (reason) {
			error = `Control failed: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** One tap or key press changes the target by one step and sends it; no typing mid-interval. */
	function step(direction: StepDirection) {
		if (!command || busy) return;
		const next = stepTarget(command, target, direction);
		if (next === null) return;
		target = next;
		void apply();
	}
	/** Hand the trainer to the rider at the resistance the workout left it on. */
	function manualResistance() {
		if (!selected.ok || !selected.value.indoorControl.includes('resistance')) return;
		command = 'resistance';
		target = MANUAL_RESISTANCE;
	}
	function onkeydown(event: KeyboardEvent) {
		// A running workout owns the keyboard; its panel maps the keys.
		if (workout && !stopped) return;
		if (!active || stopped || busy || mode !== 'indoor' || !command || target === undefined) return;
		const direction = stepKey(event);
		if (!direction) return;
		event.preventDefault();
		step(direction);
	}
	/** Discard releases resources without passing the buffers to the save pipeline. */
	function discard() {
		const destination = leavingTo;
		leavingTo = null;
		workout?.stop();
		workout = snapshot = undefined;
		steps = [];
		workoutNotice = '';
		closeAudio();
		releaseScreen();
		active?.stop();
		active = undefined;
		stopped = false;
		gpsHeld = false;
		confirmDiscard = false;
		error = status = '';
		live = { seconds: 0, paused: false, fixes: 0 };
		// The rider confirmed leaving mid-ride: continue to the page they chose. The URL is
		// SvelteKit's own navigation target, already resolved against the base path.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		if (destination) void goto(destination);
	}
	/** Keep recording after a discard or leave request. */
	function keepRecording() {
		leavingTo = null;
		confirmDiscard = false;
	}
	/** Pause the GPS watch without storing anything; the ride itself keeps running. */
	async function hold() {
		if (!active || busy) return;
		busy = true;
		error = '';
		try {
			const result = await active.hold();
			if (!result.ok) error = result.error;
			else gpsHeld = true;
		} catch (reason) {
			error = `Cannot pause GPS: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Restart a held GPS watch; recording continues in a fresh segment. */
	async function resume() {
		if (!active || busy) return;
		busy = true;
		error = '';
		try {
			const result = await active.resume();
			if (!result.ok) error = result.error;
			else gpsHeld = false;
		} catch (reason) {
			error = `Cannot resume GPS: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window {onkeydown} />

{#if selected.ok}
	{@const descriptor = selected.value}
	{@const pace = descriptor.unit === 'pace'}
	<h1>{descriptor.label} cockpit</h1>
	{#if checkingPlan}
		<p role="status">Checking your planned session...</p>
	{:else if planError}
		<p role="alert">Couldn't start the planned session. {planError}</p>
		<a href={resolve('/coach')}>Return to Coach</a>
	{:else if !active}
		<InterruptedRides
			rides={recoverable}
			{busy}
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
			<fieldset disabled={busy}>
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
					<ConnectAnyButton {pace} />
					<p>
						Connected devices also show in <a href={resolve('/settings')}>Settings</a>, where you can
						choose a type by hand.
					</p>
				{/if}
				<h2>Optional load thresholds</h2>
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
				{#if workoutId && mode === 'indoor'}
					<label class="check">
						<input
							type="checkbox"
							bind:checked={beep}
							onchange={() => {
								const saved = chooseCountdownBeep()(beep);
								if (!saved.ok) error = saved.error;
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
							if (!saved.ok) error = saved.error;
						}}
					/>
					Keep the screen on during the ride (uses more battery)
				</label>
				{#if mode === 'outdoor'}<p>
						Starting requests location access and stores the track on this device.
					</p>{/if}
				<button>{mode === 'outdoor' ? 'Start with GPS' : 'Start session'}</button>
			</fieldset>
		</form>
	{:else}
		<section class="ride" aria-label="Live ride">
			<div class="ride-state">
				<!-- Announce state changes only; the clock below is not a live region. -->
				<p role="status">
					{stopped ? 'Stopped' : gpsHeld ? 'GPS paused' : live.paused ? 'Auto-paused' : 'Recording'}
				</p>
				{#if simulate}<p class="tag">Simulated readings</p>{/if}
				<p class="tag">Stored on this device only</p>
			</div>
			<dl class="ride-stats" class:compact={!!workout}>
				<div class="hero">
					<dt>Elapsed</dt>
					<dd>{elapsed(live.seconds)}</dd>
				</div>
				<div class="hero accent">
					{#if pace}
						<dt>Pace</dt>
						<dd>{formatPace(live.sample?.speedMps ? 1000 / live.sample.speedMps : null)}</dd>
					{:else}
						<dt>Power</dt>
						<dd>{reading(live.sample?.power ?? null, 'W')}</dd>
					{/if}
				</div>
				<div>
					<dt>Cadence</dt>
					<dd>{reading(live.sample?.cadence ?? null, pace ? 'spm' : 'rpm')}</dd>
				</div>
				<div>
					<dt>Heart rate</dt>
					<dd>{reading(live.sample?.hr ?? null, 'bpm')}</dd>
				</div>
				{#if mode === 'outdoor'}
					<div>
						<dt>GPS</dt>
						<dd>{live.fixes} fixes</dd>
					</div>
				{/if}
			</dl>
			{#if mode === 'outdoor' && !stopped}
				<div class="training-fields">
					<button class="secondary" disabled={busy || gpsHeld} onclick={hold}>Pause GPS</button>
					<button class="secondary" disabled={busy || !gpsHeld} onclick={resume}>Resume GPS</button>
				</div>
				<MapPane path={mapPath} {position} {tiles} label="Live map of the recording" />
			{/if}
			{#if workoutNotice}<p class="hint">{workoutNotice}</p>{/if}
			{#if workout && snapshot && !stopped}
				<WorkoutPanel
					controller={workout}
					{snapshot}
					{steps}
					power={live.sample?.power ?? null}
					unit={descriptor.unit === 'pace' ? 'pace' : 'watts'}
					{audio}
					onerg={(on) => {
						if (on) status = '';
						else manualResistance();
					}}
				/>
			{/if}
			{#if mode === 'indoor' && descriptor.indoorControl.length && !stopped && manual}
				<div class="training-fields">
					<label>
						Control
						<select bind:value={command} onchange={() => (target = undefined)}>
							<option value={undefined}>Select control</option>
							{#each descriptor.indoorControl as key (key)}<option value={key}>
									{labels[key]}
								</option>{/each}
						</select>
					</label>
					<label>Target<input type="number" step="any" bind:value={target} /></label>
					<button
						class="secondary"
						disabled={busy || !command || target === undefined}
						onclick={apply}
					>
						Apply target
					</button>
				</div>
				{#if command}
					{@const size = `${stepSize(command)} ${units[command]}`}
					<div class="stepper" role="group" aria-label="Adjust while riding">
						<button
							class="secondary"
							aria-keyshortcuts="-"
							disabled={busy || target === undefined}
							onclick={() => step(-1)}
						>
							−{size}
						</button>
						<button
							class="secondary"
							aria-keyshortcuts="+"
							disabled={busy || target === undefined}
							onclick={() => step(1)}
						>
							+{size}
						</button>
					</div>
					<p class="hint">
						{target === undefined
							? 'Apply a first value, then step it here.'
							: `Each tap, or the − and + keys, sends a ${size} change.`}
					</p>
				{/if}
				{#if status}<p role="status">{status}</p>{/if}
			{/if}
			<div class="ride-actions">
				{#if confirmDiscard}
					<div class="confirm" role="group" aria-label="Confirm discard">
						<p>
							{leavingTo
								? 'Leaving the cockpit discards this recording. Nothing has been saved. Save it first to keep it.'
								: 'Discard this recording? Nothing has been saved.'}
						</p>
						<button class="danger" onclick={discard}>
							{leavingTo ? 'Discard and leave' : 'Yes, discard'}
						</button>
						<button class="secondary" bind:this={keepButton} onclick={keepRecording}>
							Keep recording
						</button>
					</div>
				{:else}
					<button
						class="finish"
						disabled={busy || !live.seconds || (mode === 'outdoor' && !live.fixes)}
						onclick={save}
					>
						{stopped ? 'Retry save' : 'Finish and save'}
					</button>
					<button class="secondary" disabled={busy} onclick={() => (confirmDiscard = true)}>
						Discard session
					</button>
				{/if}
			</div>
			{#if error}<p role="alert">{error}</p>{/if}
			{#if error && mode === 'outdoor' && gpsHelp(error, true)}<p class="help">
					{gpsHelp(error, true)}
				</p>{/if}
		</section>
	{/if}
{:else}<p role="alert">{selected.error}</p>{/if}
{#if error && !active}<p role="alert">{error}</p>{/if}
{#if error && !active && mode === 'outdoor' && gpsHelp(error)}<p>{gpsHelp(error)}</p>{/if}

<style>
	fieldset {
		border: 0;
		min-width: 0;
		padding: 0;
		margin: 0;
	}
	h2 {
		margin-top: 1.5rem;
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
	/* Workout-time theme (DESIGN.md rule 4): dark-first, AA in sun and in a dark room. */
	.ride {
		color-scheme: dark;
		background: var(--color-ride-bg);
		color: var(--color-ride-text);
		border-radius: 0.75rem;
		padding: clamp(1rem, 4vw, 1.75rem);
		margin-block: 1rem;
	}
	.ride :global(:focus-visible) {
		outline-color: var(--color-ride-focus);
	}
	.ride button,
	.ride select,
	.ride input {
		min-height: 3rem;
		min-width: 3rem;
		font-size: 1.125rem;
	}
	.ride button {
		background: var(--color-ride-accent);
		color: var(--color-ride-bg);
	}
	.ride button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.ride .secondary {
		background: transparent;
		color: var(--color-ride-accent-text);
		border-color: var(--color-ride-accent);
	}
	.ride .danger {
		background: var(--color-ride-danger);
	}
	.ride select,
	.ride input {
		background: var(--color-ride-bg);
		color: var(--color-ride-text);
		border-color: var(--color-ride-border);
	}
	.ride-state {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.5rem 1rem;
	}
	.ride-state p {
		margin: 0;
	}
	.ride-state [role='status'] {
		font-size: 1.25rem;
		font-weight: 750;
	}
	.tag,
	.hint,
	.ride dt {
		color: var(--color-ride-muted);
	}
	.ride-stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 1rem 1.5rem;
		margin: 1rem 0;
		padding: 1rem 0;
		border-block: 1px solid var(--color-ride-border);
		font-variant-numeric: tabular-nums;
	}
	.ride-stats dd {
		margin: 0;
		font-size: clamp(1.5rem, 5vw, 2rem);
		font-weight: 750;
		line-height: 1.2;
	}
	.ride-stats .hero {
		grid-column: span 2;
	}
	.ride-stats .hero dd {
		font-size: clamp(2.75rem, 11vw, 4.5rem);
		letter-spacing: -0.03em;
	}
	.ride-stats .accent dd {
		color: var(--color-ride-accent);
	}
	.stepper,
	.ride-actions,
	.confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	.stepper button {
		flex: 1 1 8rem;
		font-size: 1.35rem;
	}
	.ride-actions .finish {
		flex: 1 1 100%;
		min-height: 3.75rem;
		font-size: 1.3rem;
	}
	.confirm p {
		flex: 1 1 100%;
		margin: 0;
		font-weight: 700;
	}
	/* With a workout running its panel carries the big numbers; keep these to one row. */
	.ride-stats.compact {
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 0.5rem 0;
		padding: 0.5rem 0;
	}
	.ride-stats.compact .hero {
		grid-column: auto;
	}
	.ride-stats.compact dd,
	.ride-stats.compact .hero dd {
		font-size: 1.25rem;
		letter-spacing: 0;
		white-space: nowrap;
	}
	.ride-stats.compact dt {
		font-size: 1rem;
	}
	@media (max-width: 30rem) {
		.ride-stats:not(.compact) .hero {
			grid-column: 1 / -1;
		}
	}
</style>
