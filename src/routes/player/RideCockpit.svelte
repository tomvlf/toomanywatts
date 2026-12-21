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
	import WorkoutCockpit from '$lib/contexts/riding/ui/WorkoutCockpit.svelte';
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
	<!-- While a workout runs, the cockpit is the workout panel alone: no status row, tags,
	     App or Devices buttons (the start form marks the simulated choice, and a stopped
	     ride brings this row back with its failure state). -->
	{#if !session.workoutShown}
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
			</div>
		{/if}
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
		<dl class="ride-stats more">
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
	<!-- Both figure rows inside the workout's own flow; the second row stays quieter. -->
	{#snippet workoutStats()}
		<div class="workout-stats">
			{@render stats()}
			{@render more()}
		</div>
	{/snippet}
	<!-- With a workout running, Discard sits beside Finish in the workout's dock. -->
	{#snippet discard()}
		<button class="secondary" disabled={busy} onclick={() => (session.confirmDiscard = true)}>
			Discard session
		</button>
	{/snippet}
	<!-- The manual target between − and +: one tap or key sends one step. -->
	{#snippet manualTarget(control: IndoorControl)}
		{@const size = `${stepSize(control)} ${CONTROL_UNITS[control]}`}
		{@const target = session.target}
		<TargetCard
			label="Target"
			unit={CONTROL_UNITS[control]}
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
				{target === null ? '--' : `±${size}`}
			</p>
		</TargetCard>
	{/snippet}

	{#if session.workoutShown && session.workout && session.snapshot}
		<WorkoutCockpit
			controller={session.workout}
			snapshot={session.snapshot}
			steps={session.steps}
			power={live.sample?.power ?? null}
			speedMps={live.sample?.speedMps ?? null}
			ftp={session.ftp}
			unit={descriptor.unit === 'pace' ? 'pace' : 'watts'}
			name={workoutName}
			audio={session.audio}
			stats={workoutStats}
			{discard}
			onerg={(on) => {
				if (on) session.status = '';
				else session.manualResistance();
			}}
		>
			{#snippet finish()}
				<button
					class="finish"
					class:quiet={!session.snapshot?.view.done}
					disabled={busy || !live.seconds}
					onclick={() => session.save()}
				>
					Finish and save
				</button>
			{/snippet}
		</WorkoutCockpit>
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
			<div class="control-row">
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
				<label class="target-field">Target<input type="number" step="any" bind:value={session.target} /></label>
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
	<div class="ride-actions">
		{#if session.confirmDiscard}
			<div class="confirm" role="group" aria-label="Confirm discard">
				<p>
					{session.leavingTo
						? 'Leave and discard this unsaved ride?'
						: 'Discard this unsaved ride?'}
				</p>
				<button class="danger" onclick={() => session.discard()}>
					{session.leavingTo ? 'Discard and leave' : 'Yes, discard'}
				</button>
				<button class="secondary" bind:this={keepButton} onclick={() => session.keepRecording()}>
					Keep recording
				</button>
			</div>
		{:else}
			<!-- With a workout running, Finish and Discard sit in the workout's dock. -->
			{#if !session.workoutShown}
				<button
					class="finish"
					disabled={busy || !live.seconds || (mode === 'outdoor' && !live.fixes)}
					onclick={() => session.save()}
				>
					{stopped ? 'Retry save' : 'Finish and save'}
				</button>
				<button class="secondary" disabled={busy} onclick={() => (session.confirmDiscard = true)}>
					Discard session
				</button>
			{/if}
		{/if}
	</div>
	{#if session.error}<p role="alert" class="error">{session.error}</p>{/if}
	{#if session.error && mode === 'outdoor' && gpsHelp(session.error, true)}<p class="help">
			{gpsHelp(session.error, true)}
		</p>{/if}
</section>

<style>
	/* Workout-time screen (DESIGN.md rule 4): the chosen scheme's colours, AA in every scheme,
	   one continuous instrument divided by hairlines, ghost buttons with one filled primary. */
	.ride {
		/* Condensed figures where the phone has them (Roboto Condensed on Android); no download. */
		--cockpit-figures:
			'Barlow Condensed', 'Roboto Condensed', sans-serif-condensed, 'Arial Narrow', system-ui,
			sans-serif;
		display: flex;
		flex-direction: column;
		color: var(--color-text);
		margin-block: 0 1rem;
	}
	.ride p {
		margin: 0;
		max-width: none;
	}
	/* Ghost buttons by default; the state's one primary action is filled. */
	.ride button {
		min-height: 3rem;
		min-width: 3rem;
		padding-inline: 1rem;
		font-size: 1.125rem;
		font-weight: 650;
		border: 1px solid var(--color-control-border);
		border-radius: 0.75rem;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.ride button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.ride .finish {
		background: var(--action);
		border-color: transparent;
		color: var(--color-on-action);
	}
	.ride .finish.quiet {
		background: var(--color-surface-sunken);
		border-color: var(--color-control-border);
		color: var(--color-text);
	}
	.ride .danger {
		background: var(--color-surface);
		color: var(--color-danger);
		border-color: var(--color-danger);
	}
	.ride select,
	.ride input {
		min-height: 3rem;
		font-size: 1.125rem;
		background: var(--color-surface);
		color: var(--color-text);
		border: 1px solid var(--color-control-border);
		border-radius: 0.625rem;
	}
	/* One row: the status and tags wrap among themselves, the buttons stay beside them. */
	.ride-top {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.25rem 0.75rem;
	}
	.ride-meta {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem 0.75rem;
	}
	.ride-top .state {
		font-size: 1rem;
		font-weight: 750;
		color: var(--color-text-strong);
	}
	.tag {
		font-size: 1rem;
		color: var(--color-muted);
		border: 1px solid var(--color-border);
		border-radius: 999px;
		padding: 0.125rem 0.625rem;
		white-space: nowrap;
	}
	.top-actions {
		display: flex;
		gap: 0.5rem;
		margin-left: auto;
	}
	/* Sections divide by hairlines, not boxed cards. */
	.devices,
	.panel {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding-block: 0.75rem;
		border-top: 1px solid var(--color-border);
	}
	.devices :global(.connect-any button) {
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border: 1px solid var(--color-control-border);
		border-radius: 0.75rem;
		font-weight: 650;
	}
	.hint {
		font-size: 1rem;
		color: var(--color-muted);
		padding-block: 0.25rem;
	}
	/* Control, value and Apply wrap beside each other, so the trainer controls take one row. */
	.control-row {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.75rem;
	}
	.control-row label {
		display: grid;
		gap: 0.375rem;
		flex: 1 1 8rem;
		min-width: 0;
		font-size: 1rem;
		font-weight: 650;
	}
	.control-row .target-field {
		flex: 0 1 6rem;
	}
	.control-row input,
	.control-row select {
		width: 100%;
		min-width: 0;
	}
	.control-row button {
		flex: 0 0 auto;
	}
	/* Ride figures: three columns split by rules, the number large and its unit beside it. */
	.ride-stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem 0;
		margin: 0;
		padding-top: 0.75rem;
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
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
		white-space: nowrap;
	}
	.ride-stats dd {
		margin: 0;
		font-family: var(--cockpit-figures);
		font-size: clamp(1.375rem, 6vw, 2.25rem);
		font-weight: 800;
		line-height: 1.1;
		color: var(--color-text-strong);
		white-space: nowrap;
	}
	.ride-stats .unit {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-muted);
	}
	/* The workout cockpit stacks both figure rows in its own flow; the second stays quieter. */
	.workout-stats {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}
	.workout-stats .ride-stats dd {
		font-size: 1.5rem;
	}
	.workout-stats .ride-stats.more dd {
		font-size: 1.25rem;
	}
	/* Phone-first: the actions stack full-width; side by side once there is room. */
	.ride-actions,
	.confirm {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		border-top: 1px solid var(--color-border);
		padding-top: 0.75rem;
	}
	.confirm p {
		font-size: 1rem;
		font-weight: 700;
	}
	.ride-actions .finish {
		min-height: 3.5rem;
		font-size: 1.25rem;
		font-weight: 750;
	}
	@media (min-width: 30rem) {
		.ride-actions,
		.confirm {
			flex-direction: row;
			flex-wrap: wrap;
		}
		.ride-actions > button,
		.confirm button {
			flex: 1 1 8rem;
		}
		.ride-actions .finish {
			flex: 3 1 12rem;
		}
		.confirm p {
			flex: 1 1 100%;
		}
	}
	.error {
		font-size: 1rem;
		color: var(--color-danger);
		padding-top: 0.5rem;
	}
	.help {
		font-size: 1rem;
		color: var(--color-muted);
		padding-top: 0.25rem;
	}
</style>
