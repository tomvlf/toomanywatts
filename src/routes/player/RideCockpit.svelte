<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import type { IndoorControl, SportDescriptor } from '$lib/shared-kernel/sports';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
	import { gpsHelp } from '$lib/contexts/app-shell/ui/permission-help';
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
	import WorkoutPanel from '$lib/contexts/riding/ui/WorkoutPanel.svelte';
	import LivePower from '$lib/contexts/riding/ui/LivePower.svelte';
	import TargetCard from '$lib/contexts/riding/ui/TargetCard.svelte';
	import CourseCard from '$lib/contexts/riding/ui/CourseCard.svelte';
	import GearCard from '$lib/contexts/riding/ui/GearCard.svelte';
	import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';

	/** The live ride: its figures, what runs on it, trainer control, GPS and finishing. */
	let {
		session,
		descriptor,
		mode,
		simulate,
		workoutName,
		tiles
	}: {
		session: RideSession;
		descriptor: SportDescriptor;
		mode: 'indoor' | 'outdoor';
		simulate: boolean;
		workoutName: string;
		/** Opt-in tiles from Settings; null keeps the offline grid. */
		tiles: TileLayerDto | null;
	} = $props();

	let pace = $derived(descriptor.unit === 'pace');
	let live = $derived(session.live);
	let stopped = $derived(session.stopped);
	let busy = $derived(session.busy);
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
	let keepButton = $state<HTMLButtonElement>();
	$effect(() => {
		if (session.confirmDiscard) keepButton?.focus();
	});
</script>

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
		{#if space < 0}{text}{:else}{text.slice(0, space)}<span class="unit">
				{text.slice(space)}
			</span>{/if}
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
				{target === null ? 'Apply a first value, then step it here.' : `${size} per tap or − + key`}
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
				<button class="secondary" disabled={busy || session.gpsHeld} onclick={() => session.hold()}>
					Pause GPS
				</button>
				<button
					class="secondary"
					disabled={busy || !session.gpsHeld}
					onclick={() => session.resume()}
				>
					Resume GPS
				</button>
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
			{#if session.command && session.workoutShown}{@render manualTarget(session.command)}{/if}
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
				<button class="secondary" bind:this={keepButton} onclick={() => session.keepRecording()}>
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
			<button class="secondary" disabled={busy} onclick={() => (session.confirmDiscard = true)}>
				Discard session
			</button>
		{/if}
	</div>
	{#if session.error}<p role="alert">{session.error}</p>{/if}
	{#if session.error && mode === 'outdoor' && gpsHelp(session.error, true)}<p class="help">
			{gpsHelp(session.error, true)}
		</p>{/if}
</section>

<style>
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
</style>
