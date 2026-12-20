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
	<p class="session-info">{workoutName || prescription.workoutId} · {prescription.minutes} min</p>
{/if}
{#if workoutId && workoutName && !prescription}<p class="session-info">{workoutName}</p>{/if}
<form onsubmit={start}>
	<fieldset disabled={session.busy}>
		<!-- Card 1: Sport & Mode -->
		<div class="card">
			{#if !link}
				<div class="card-section">
					<span class="card-label" id="sport-label">Sport</span>
					<div class="toggle-group" role="radiogroup" aria-labelledby="sport-label">
						{#each sportOptions as option (option.id)}
							<button
								type="button"
								class="toggle-btn"
								class:active={sport === option.id}
								role="radio"
								aria-checked={sport === option.id}
								onclick={() => (sport = option.id)}
							>
								<SportIcon sport={option.id} kind={null} label={option.label} />
								<span>{option.label}</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}
			<div class="card-section">
				<span class="card-label" id="mode-label">Mode</span>
				<div class="toggle-group" role="radiogroup" aria-labelledby="mode-label">
					<button
						type="button"
						class="toggle-btn"
						class:active={mode === 'indoor'}
						role="radio"
						aria-checked={mode === 'indoor'}
						onclick={() => (mode = 'indoor')}
					>
						<span class="toggle-icon">🏠</span>
						<span>Indoor</span>
					</button>
					{#if descriptor.outdoorSensors.includes('gps')}
						<button
							type="button"
							class="toggle-btn"
							class:active={mode === 'outdoor'}
							role="radio"
							aria-checked={mode === 'outdoor'}
							onclick={() => (mode = 'outdoor')}
						>
							<span class="toggle-icon">🗺️</span>
							<span>Outdoor GPS</span>
						</button>
					{/if}
				</div>
			</div>
		</div>

		<!-- Card 2: Connection -->
		<div class="card">
			{#if simulate}
				<p class="simulated-note">Saved as simulated</p>
			{:else}
				<ConnectAnyButton />
			{/if}
			{#if !link}
				<div class="card-section" style="margin-top: 1rem;">
					<span class="card-label" id="source-label">Sensor source</span>
					<div class="radio-group" role="radiogroup" aria-labelledby="source-label">
						<button
							type="button"
							class="radio-btn"
							class:active={!simulate}
							role="radio"
							aria-checked={!simulate}
							onclick={() => (simulate = false)}
						>
							<span class="radio-dot"></span>
							<span>Devices</span>
						</button>
						<button
							type="button"
							class="radio-btn"
							class:active={simulate}
							role="radio"
							aria-checked={simulate}
							onclick={() => (simulate = true)}
						>
							<span class="radio-dot"></span>
							<span>Simulator</span>
						</button>
					</div>
				</div>
			{/if}
		</div>

		<!-- Card 3: More options (collapsible) -->
		<details class="collapsible">
			<summary>
				<span>⚙️ More options</span>
			</summary>
			<div class="collapsible-content">
				<details class="thresholds">
					<summary>Thresholds</summary>
					<div class="training-fields">
						<label>
							{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
							<input bind:value={choices.threshold} placeholder={pace ? 'm:ss' : 'Watts'} />
						</label>
						<label>
							Threshold heart rate (bpm)
							<input type="number" min="1" bind:value={choices.hr} />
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
						Beep before step change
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
					Keep screen on
				</label>
			</div>
		</details>

		{#if mode === 'outdoor' && !gpsAvailable}<p role="alert" class="error-message">
				{GPS_UNAVAILABLE}
			</p>{/if}

		<!-- Primary CTA -->
		<button
			class="start-btn"
			disabled={session.busy || (mode === 'outdoor' && !gpsAvailable)}
			type="submit"
		>
			<span class="start-icon">🚀</span>
			<span>{mode === 'outdoor' ? 'Start with GPS' : 'Start Ride'}</span>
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

	.session-info {
		margin: 0 0 1rem;
		padding: 0.75rem 1rem;
		background: var(--color-surface-sunken);
		border-radius: 0.5rem;
		font-weight: 600;
		color: var(--color-text);
	}

	/* Card component */
	.card {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 1rem;
		padding: 1.25rem;
		margin-bottom: 1rem;
	}

	.card-section {
		margin-bottom: 1rem;
	}

	.card-section:last-child {
		margin-bottom: 0;
	}

	.card-label {
		display: block;
		font-size: 0.8125rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--color-muted);
		margin-bottom: 0.75rem;
	}

	/* Toggle button group */
	.toggle-group {
		display: flex;
		gap: 0.5rem;
	}

	.toggle-btn {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		padding: 1rem 0.5rem;
		min-height: 72px;
		background: var(--color-surface-sunken);
		border: 2px solid transparent;
		border-radius: 0.75rem;
		cursor: pointer;
		transition: all 0.15s ease;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-muted);
	}

	.toggle-btn:hover {
		background: var(--color-action-soft);
	}

	.toggle-btn.active {
		background: var(--color-action-soft);
		border-color: var(--action);
		color: var(--color-text-strong);
	}

	.toggle-btn :global(svg) {
		width: 24px;
		height: 24px;
	}

	.toggle-icon {
		font-size: 1.5rem;
		line-height: 1;
	}

	/* Radio toggle for sensor source */
	.radio-group {
		display: flex;
		gap: 0.5rem;
	}

	.radio-btn {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		min-height: 48px;
		background: var(--color-surface-sunken);
		border: 2px solid transparent;
		border-radius: 0.5rem;
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-muted);
		transition: all 0.15s ease;
	}

	.radio-btn:hover {
		background: var(--color-action-soft);
	}

	.radio-btn.active {
		background: var(--color-action-soft);
		border-color: var(--action);
		color: var(--color-text-strong);
	}

	.radio-dot {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 2px solid var(--color-control-border);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.radio-btn.active .radio-dot {
		border-color: var(--action);
	}

	.radio-btn.active .radio-dot::after {
		content: '';
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--action);
	}

	.simulated-note {
		margin: 0;
		padding: 0.75rem;
		background: var(--color-warn-soft);
		border-radius: 0.5rem;
		color: var(--color-warn-text);
		font-size: 0.875rem;
	}

	/* Collapsible card */
	.collapsible {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 1rem;
		margin-bottom: 1rem;
		overflow: hidden;
	}

	.collapsible > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		cursor: pointer;
		font-weight: 600;
		color: var(--color-text);
		list-style: none;
		min-height: 48px;
	}

	.collapsible > summary::-webkit-details-marker {
		display: none;
	}

	.collapsible > summary::after {
		content: '▼';
		font-size: 0.75rem;
		color: var(--color-muted);
		transition: transform 0.2s ease;
	}

	.collapsible[open] > summary::after {
		transform: rotate(180deg);
	}

	.collapsible-content {
		padding: 0 1.25rem 1.25rem;
		border-top: 1px solid var(--color-border-soft);
	}

	/* Nested thresholds details */
	.thresholds {
		margin-bottom: 1rem;
	}

	.thresholds summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.75rem;
		cursor: pointer;
		font-weight: 600;
		list-style: default;
	}

	.training-fields {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 1rem;
		margin: 1rem 0;
	}

	.training-fields label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
		flex: 1 1 12rem;
		min-width: 0;
	}

	.training-fields input,
	.training-fields select {
		width: 100%;
		padding: 0.75rem;
		min-height: 48px;
		font-size: 1rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.5rem;
		background: var(--color-surface);
		color: var(--color-text);
	}

	.training-fields input:focus,
	.training-fields select:focus {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 3rem;
		padding: 0.5rem 0;
		font-size: 0.9375rem;
		color: var(--color-text);
	}

	.check input {
		min-height: 1.5rem;
		min-width: 1.5rem;
		accent-color: var(--action);
	}

	.error-message {
		margin: 0 0 1rem;
		padding: 0.75rem 1rem;
		background: var(--color-warn-soft);
		border: 1px solid var(--color-warn-border);
		border-radius: 0.5rem;
		color: var(--color-warn-text);
	}

	/* Primary CTA */
	.start-btn {
		width: 100%;
		padding: 1.25rem;
		min-height: 64px;
		font-size: 1.25rem;
		font-weight: 700;
		background: var(--action);
		color: var(--color-on-action);
		border: none;
		border-radius: 1rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		transition: all 0.15s ease;
		box-shadow: 0 2px 8px var(--color-shadow-soft);
	}

	.start-btn:hover:not(:disabled) {
		background: var(--color-action-strong);
		box-shadow: 0 4px 12px var(--color-shadow);
	}

	.start-btn:active:not(:disabled) {
		transform: scale(0.98);
	}

	.start-btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.start-icon {
		font-size: 1.5rem;
		line-height: 1;
	}

	/* Mobile adjustments */
	@media (max-width: 480px) {
		.card {
			padding: 1rem;
			border-radius: 0.75rem;
		}

		.toggle-btn {
			min-height: 64px;
			padding: 0.75rem 0.25rem;
		}

		.toggle-icon {
			font-size: 1.25rem;
		}

		.start-btn {
			min-height: 56px;
			font-size: 1.125rem;
		}
	}

	/* Reduced motion */
	@media (prefers-reduced-motion: reduce) {
		.toggle-btn,
		.radio-btn,
		.start-btn,
		.collapsible > summary::after {
			transition: none;
		}
	}
</style>
