<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { sportId, type SportDescriptor } from '$lib/shared-kernel/sports';
	import { ok, type Result } from '$lib/shared-kernel/types';
	import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import { GPS_UNAVAILABLE } from '$lib/contexts/app-shell/ui/permission-help';
	import GpxRouteImport from '$lib/contexts/outdoor/ui/GpxRouteImport.svelte';
	import type { RideRequest, RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
	import { chooseCountdownBeep, chooseKeepScreenOn } from '$lib/contexts/riding/module';
	import { outdoor } from '$lib/composition';
	import type { StartChoices } from './start-choices.svelte';

	type PlannedSession = NonNullable<App.PageState['plannedSession']>;
	/** Today's recommendation still names this planned session; the session it prescribes. */
	type PlanCheck = (link: PlannedSession) => Promise<Result<NonNullable<CoachDecision['session']>>>;

	let {
		session,
		choices,
		descriptor,
		sport = $bindable(),
		mode = $bindable(),
		simulate = $bindable(),
		planError = $bindable(),
		link,
		workoutId,
		workoutName,
		prescription,
		checkPlannedSession
	}: {
		session: RideSession;
		choices: StartChoices;
		descriptor: SportDescriptor;
		sport: string;
		mode: 'indoor' | 'outdoor';
		simulate: boolean;
		planError: string;
		link: App.PageState['plannedSession'];
		workoutId: string | undefined;
		workoutName: string;
		prescription: CoachDecision['session'];
		checkPlannedSession: PlanCheck;
	} = $props();

	let pace = $derived(descriptor.unit === 'pace');
	/** A course is a free indoor ride on a sport whose trainer takes a slope. */
	let courseOffered = $derived(
		!workoutId && !link && mode === 'indoor' && descriptor.indoorControl.includes('slope')
	);
	/** Shifting needs a trainer that takes an ERG target, indoors and without a workout. */
	let shiftingOffered = $derived(
		!workoutId && !link && mode === 'indoor' && descriptor.indoorControl.includes('erg')
	);
	$effect(() => {
		if (courseOffered) choices.readCourses();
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
		typeof navigator !== 'undefined' && isSecureContext && !!navigator.geolocation;

	/** Store a chosen GPX file as a route for indoor course rides; it never leaves the device. */
	async function importRoute(xml: string) {
		const app = await outdoor();
		const imported = await app.importRoute({ id: crypto.randomUUID(), source: { xml } });
		return imported.ok ? ok({ id: imported.value.id, name: imported.value.name }) : imported;
	}

	/**
	 * Validate optional calibration before starting any device or GPS work. Load the
	 * capture module only on submit, keeping permission requests behind a deliberate action.
	 */
	function start(event: SubmitEvent) {
		event.preventDefault();
		if (session.busy || (link && (!prescription || planError))) return;
		session.error = session.status = '';
		if (mode === 'outdoor' && !gpsAvailable) {
			session.error = GPS_UNAVAILABLE;
			return;
		}
		// Create audio inside the gesture, before any await, or the browser keeps it suspended.
		if (choices.beep && workoutId && mode === 'indoor' && !session.audio) {
			try {
				session.audio = new AudioContext();
			} catch (cause) {
				session.error = `Sound is unavailable here: ${String(cause)}`;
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
			session.error = pace ? 'Enter a positive pace as m:ss.' : 'Enter a positive FTP in watts.';
			return;
		}
		void session.start(() => prepare(value));
	}

	/**
	 * Read and check everything a start needs before any device or GPS work: the planned
	 * session, the workout steps, the course and the shifting weight. Null stays on the form.
	 */
	async function prepare(value: number): Promise<RideRequest | null> {
		const { threshold, hr } = choices;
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
		const chosen = courseOffered ? courseFrom(choices.courseChoice) : null;
		const profile = chosen ? await loadCourse(chosen) : null;
		if (session.disposed) return null;
		if (profile && !profile.ok) {
			session.error = `Cannot ride this course: ${profile.error} Choose another course or ride free.`;
			return null;
		}
		// Shifting needs rider plus bike mass before the ride starts; a typed weight is saved first.
		let mass: number | null = null;
		if (shiftingOffered && choices.shiftingOn) {
			const { saveBodyWeight, shiftingMass } = await import('$lib/activity');
			if (choices.weightNeeded) {
				const typed = choices.bodyWeight.trim();
				const kg = Number(typed.replace(',', '.'));
				if (!typed || !Number.isFinite(kg)) {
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
				choices.weightNeeded = read.ok;
				return null;
			}
			choices.weightNeeded = false;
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
			keepAwake: choices.keepAwake,
			resistance: descriptor.indoorControl.includes('resistance')
		};
	}
</script>

{#if prescription}
	<p>
		Planned session: {prescription.minutes} minutes ({workoutName || prescription.workoutId}).
	</p>
{/if}
{#if workoutId}
	<p>
		{workoutName ? `${workoutName}: the` : 'The'} cockpit runs each step and sets the trainer in ERG mode.
		{pace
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
				Connected devices also show in <a href={resolve('/settings')}>Settings</a>, where you can
				choose a type by hand.
			</p>
		{/if}
		<details class="thresholds">
			<summary>Optional load thresholds</summary>
			<p>Use measured values for this sport. Leave unknown thresholds blank.</p>
			{#if choices.prefilled}<p>
					Filled in from your thresholds on <a href={resolve('/athlete')}>Athlete</a>. Changes here
					apply to this session only.
				</p>{/if}
			<div class="training-fields">
				<label>
					{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
					<input bind:value={choices.threshold} placeholder={pace ? 'm:ss' : 'Watts'} />
				</label>
				<label>
					Threshold heart rate (bpm)<input type="number" min="1" bind:value={choices.hr} />
				</label>
			</div>
		</details>
		{#if courseOffered}
			{@const courses = choices.courses}
			<div class="training-fields">
				<label>
					Course
					<select bind:value={choices.courseChoice}>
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
				A course sets the trainer's slope from its profile as your trainer's speed moves you along.
				Only climbs you rode have an elevation profile to follow.
			</p>
			{#if choices.coursesError}<p role="alert">{choices.coursesError}</p>{/if}
			<GpxRouteImport
				{importRoute}
				onimported={(route) => choices.refreshCourses(`route:${route.id}`)}
			/>
		{/if}
		{#if shiftingOffered}
			<label class="check">
				<input
					type="checkbox"
					bind:checked={choices.shiftingOn}
					onchange={() => void choices.checkWeight()}
				/>
				Virtual shifting
			</label>
			<p class="hint">
				Your trainer holds the power your cadence and gear would take on the road, on the course's
				grade or on the flat. Weight is your body weight plus the bike from Settings.
			</p>
			{#if choices.shiftingOn && choices.weightNeeded}
				<label>
					Body weight (kg)
					<input
						bind:value={choices.bodyWeight}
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
					bind:checked={choices.beep}
					onchange={() => {
						const saved = chooseCountdownBeep()(choices.beep);
						if (!saved.ok) session.error = saved.error;
					}}
				/>
				Beep 3 seconds before each step change
			</label>
		{/if}
		<label class="check">
			<input
				type="checkbox"
				bind:checked={choices.keepAwake}
				onchange={() => {
					const saved = chooseKeepScreenOn()(choices.keepAwake);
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
	.hint {
		color: var(--color-muted);
	}
</style>
