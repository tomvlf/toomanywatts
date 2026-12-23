<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SPORTS, sportId, type SportDescriptor } from '$lib/shared-kernel/sports';
	import { ok, type Result } from '$lib/shared-kernel/types';
	import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import SportIcon from '$lib/contexts/analysis/ui/activities/SportIcon.svelte';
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
		// Native validation is off (novalidate), so this is the one place bad input is reported.
		const hr = choices.hr;
		if (hr != null && (!Number.isFinite(hr) || hr < 1)) {
			session.error = 'Enter a positive threshold heart rate in bpm.';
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

	/** Sport options for the toggle group. */
	const sportOptions = Object.values(SPORTS);
</script>

{#if prescription}
	<div class="session-banner">
		<p class="session-name">{workoutName || prescription.workoutId}</p>
		<p class="session-meta">{prescription.minutes} min planned</p>
	</div>
{:else if workoutId && workoutName}
	<div class="session-banner">
		<p class="session-name">{workoutName}</p>
	</div>
{/if}
<form class="start-form" onsubmit={start} novalidate>
	<fieldset disabled={session.busy}>
		{#if !link}
			<div class="group">
				<p class="group-label" id="sport-label">Sport</p>
				<div class="segmented" role="radiogroup" aria-labelledby="sport-label">
					{#each sportOptions as option (option.id)}
						<label class="segment">
							<input
								type="radio"
								name="sport"
								value={option.id}
								checked={sport === option.id}
								onchange={() => (sport = option.id)}
							/>
							<span class="segment-icon" aria-hidden="true">
								<SportIcon sport={option.id} kind={null} label={option.label} />
							</span>
							<span>{option.label}</span>
						</label>
					{/each}
				</div>
			</div>
		{/if}
		<div class="group-row">
			<div class="group">
				<p class="group-label" id="mode-label">Mode</p>
				<div class="segmented" role="radiogroup" aria-labelledby="mode-label">
					<label class="segment">
						<input
							type="radio"
							name="mode"
							value="indoor"
							checked={mode === 'indoor'}
							onchange={() => (mode = 'indoor')}
						/>
						<svg class="segment-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
							<path d="M4 11.5L12 5l8 6.5M6.5 10V20h11V10M10 20v-5.5h4V20" />
						</svg>
						<span>Indoor</span>
					</label>
					{#if descriptor.outdoorSensors.includes('gps')}
						<label class="segment">
							<input
								type="radio"
								name="mode"
								value="outdoor"
								checked={mode === 'outdoor'}
								onchange={() => (mode = 'outdoor')}
							/>
							<svg class="segment-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
								<path d="M12 21s-6.5-5.7-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.3 12 21 12 21z" />
								<circle cx="12" cy="10.5" r="2.3" />
							</svg>
							<span>Outdoor GPS</span>
						</label>
					{/if}
				</div>
			</div>
			{#if !link}
				<div class="group">
					<p class="group-label" id="source-label">Sensor source</p>
					<div class="segmented row" role="radiogroup" aria-labelledby="source-label">
						<label class="segment">
							<input
								type="radio"
								name="source"
								value="devices"
								checked={!simulate}
								onchange={() => (simulate = false)}
							/>
							<span>Devices</span>
						</label>
						<label class="segment">
							<input
								type="radio"
								name="source"
								value="simulator"
								checked={simulate}
								onchange={() => (simulate = true)}
							/>
							<span>Simulator</span>
						</label>
					</div>
				</div>
			{/if}
		</div>

		<div class="group connect">
			{#if simulate}
				<p class="simulated-note">Saved as simulated</p>
			{:else}
				<ConnectAnyButton />
			{/if}
		</div>

		<details class="options">
			<summary>More options</summary>
			<div class="options-body">
				<div class="group">
					<p class="group-label" id="thresholds-label">Thresholds</p>
					<div class="fields" role="group" aria-labelledby="thresholds-label">
						<label class="field">
							<span class="field-label">{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}</span>
							<input bind:value={choices.threshold} placeholder={pace ? 'm:ss' : 'Watts'} />
						</label>
						<label class="field">
							<span class="field-label">Threshold heart rate (bpm)</span>
							<input type="number" min="1" bind:value={choices.hr} />
						</label>
					</div>
				</div>
				{#if courseOffered}
					{@const courses = choices.courses}
					<div class="group">
						<label class="field">
							<span class="field-label">Course</span>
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
						{#if choices.coursesError}<p role="alert" class="error-message">{choices.coursesError}</p>{/if}
						<GpxRouteImport
							{importRoute}
							onimported={(route) => choices.refreshCourses(`route:${route.id}`)}
						/>
					</div>
				{/if}
				{#if shiftingOffered}
					<div class="group">
						<label class="check">
							<input
								type="checkbox"
								bind:checked={choices.shiftingOn}
								onchange={() => void choices.checkWeight()}
							/>
							<span>Virtual shifting</span>
						</label>
						{#if choices.shiftingOn && choices.weightNeeded}
							<label class="field">
								<span class="field-label">Body weight (kg)</span>
								<input
									bind:value={choices.bodyWeight}
									inputmode="decimal"
									autocomplete="off"
									placeholder="kg"
								/>
							</label>
						{/if}
					</div>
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
						<span>Beep before step change</span>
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
					<span>Keep screen on</span>
				</label>
			</div>
		</details>

		{#if mode === 'outdoor' && !gpsAvailable}<p role="alert" class="error-message">
				{GPS_UNAVAILABLE}
			</p>{/if}

		<button
			class="start-btn"
			disabled={session.busy || (mode === 'outdoor' && !gpsAvailable)}
			type="submit"
		>
			{mode === 'outdoor' ? 'Start with GPS' : 'Start ride'}
		</button>
	</fieldset>
</form>

<style>
	fieldset {
		border: 0;
		min-width: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.start-form,
	.session-banner {
		max-width: 46rem;
	}

	/* The planned session or opened workout the start belongs to. */
	.session-banner {
		margin-bottom: 1.5rem;
		padding: 0.875rem 1rem;
		background: var(--color-action-soft);
		border-left: 3px solid var(--action);
		border-radius: 0.5rem;
	}
	.session-banner p {
		margin: 0;
		max-width: none;
	}
	.session-name {
		font-weight: 700;
		color: var(--color-text-strong);
	}
	.session-meta {
		color: var(--color-muted);
	}

	/* One labeled group per choice; hairlines and spacing, not boxed cards. */
	.group {
		display: grid;
		gap: 0.625rem;
		min-width: 0;
	}
	.group-row {
		display: grid;
		gap: 1.5rem;
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 40rem) {
		.group-row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.group-label {
		margin: 0;
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-text);
	}

	/* Segmented choice: a sunken track with the selected option raised on it. */
	.segmented {
		display: flex;
		gap: 0.25rem;
		padding: 0.25rem;
		background: var(--color-surface-sunken);
		border: 1px solid var(--color-border-soft);
		border-radius: 0.875rem;
	}
	.segment {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		min-height: 4rem;
		padding: 0.5rem;
		background: transparent;
		border: 0;
		border-radius: 0.625rem;
		color: var(--color-muted);
		font-size: 1rem;
		font-weight: 600;
		cursor: pointer;
	}
	.segmented.row .segment {
		flex-direction: row;
		min-height: 3rem;
	}
	/* The radio covers the whole segment, so the entire pill is the target. */
	.segment input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.segment:hover {
		color: var(--color-text);
	}
	.segment:has(input:checked) {
		background: var(--color-surface);
		color: var(--color-text-strong);
		box-shadow: 0 1px 2px var(--color-shadow-soft);
	}
	.segment:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.segment-icon {
		width: 1.5rem;
		height: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.segment-icon :global(svg) {
		width: 1.5rem;
		height: 1.5rem;
	}

	/* The connect button stays secondary next to the start action. */
	.connect :global(.connect-any) {
		display: grid;
		gap: 0.5rem;
		justify-items: start;
	}
	.connect :global(.connect-any button) {
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border: 1px solid var(--color-control-border);
		border-radius: 0.625rem;
		font-weight: 650;
		padding-inline: 1.25rem;
	}
	.connect :global(.connect-any button:hover) {
		background: var(--color-action-soft);
	}
	.connect :global(.connect-any p) {
		margin: 0;
	}

	.simulated-note {
		margin: 0;
		justify-self: start;
		padding: 0.5rem 0.875rem;
		background: var(--color-warn-soft);
		border-radius: 0.625rem;
		color: var(--color-warn-text);
		font-size: 1rem;
		font-weight: 600;
	}

	/* One disclosure for everything optional; no nested disclosures. */
	.options {
		border-top: 1px solid var(--color-border);
	}
	.options > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 3.5rem;
		cursor: pointer;
		list-style: none;
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-text);
	}
	.options > summary::-webkit-details-marker {
		display: none;
	}
	.options > summary::after {
		content: '';
		flex: none;
		width: 0.55rem;
		height: 0.55rem;
		margin-right: 0.35rem;
		border-right: 2px solid var(--color-muted);
		border-bottom: 2px solid var(--color-muted);
		transform: rotate(45deg);
		transition: transform 0.15s ease;
	}
	.options[open] > summary::after {
		transform: rotate(225deg);
	}
	.options-body {
		display: grid;
		gap: 1.25rem;
		padding-block: 0.25rem 0.5rem;
	}

	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
	}
	.field {
		display: grid;
		gap: 0.375rem;
		flex: 1 1 12rem;
		min-width: 0;
	}
	.field-label {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-text);
	}
	.field input,
	.field select {
		width: 100%;
		min-height: 3rem;
		padding: 0.625rem 0.75rem;
		font-size: 1rem;
		color: var(--color-text);
		background: var(--color-surface);
		border: 1px solid var(--color-control-border);
		border-radius: 0.625rem;
		box-sizing: border-box;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 3rem;
		font-size: 1rem;
		color: var(--color-text);
		cursor: pointer;
	}
	.check input {
		flex: none;
		width: 1.375rem;
		height: 1.375rem;
		margin: 0;
		accent-color: var(--action);
	}

	.error-message {
		margin: 0;
		max-width: none;
		padding: 0.75rem 1rem;
		background: var(--color-warn-soft);
		border: 1px solid var(--color-warn-border);
		border-radius: 0.625rem;
		color: var(--color-warn-text);
		font-size: 1rem;
	}

	/* The one bold action on the page. */
	.start-btn {
		width: 100%;
		min-height: 4rem;
		padding: 0.75rem 1.5rem;
		background: var(--action);
		color: var(--color-on-action);
		border: 0;
		border-radius: 0.875rem;
		font-size: 1.25rem;
		font-weight: 750;
		letter-spacing: -0.01em;
		cursor: pointer;
	}
	.start-btn:hover:not(:disabled) {
		background: var(--color-action-strong);
	}
	.start-btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
</style>
