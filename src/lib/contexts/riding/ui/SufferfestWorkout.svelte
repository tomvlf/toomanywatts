<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import type {
		RunStep,
		RunView,
		WorkoutController,
		WorkoutSnapshot
	} from '../application/use-cases/RunWorkout';
	import { elapsed, powerZone, powerZoneLabel } from './cockpit';
	import {
		countdownCue,
		stepLength,
		targetLabel,
		workoutKey,
		type WorkoutAction
	} from './workout';
	import PowerProfile from './PowerProfile.svelte';

	/**
	 * The workout panel: the power ring against its target, the session's power profile card
	 * with its time axis, the step countdown with the next step, target and intensity, and the
	 * step controls. All colours come from the active scheme's tokens; no motion, per
	 * DESIGN.md rule 4.
	 */
	let {
		controller,
		snapshot,
		steps,
		power,
		unit,
		audio,
		onerg,
		speedMps = null,
		ftp = null,
		name = '',
		stats,
		finish
	}: {
		controller: WorkoutController;
		snapshot: WorkoutSnapshot;
		steps: readonly RunStep[];
		power: number | null;
		unit: 'watts' | 'pace';
		audio?: AudioContext;
		onerg: (on: boolean) => void;
		speedMps?: number | null;
		ftp?: number | null;
		name?: string;
		stats?: Snippet;
		finish?: Snippet;
	} = $props();

	let pace = $derived(unit === 'pace');
	let view = $derived(snapshot.view);

	let liveValue = $derived.by(() => {
		if (pace)
			return speedMps
				? formatPace(1000 / speedMps).replace(' min/km', '')
				: '--';
		return power === null ? '--' : String(Math.round(power));
	});

	let zone = $derived(
		!pace && power !== null && ftp !== null ? powerZone(power, ftp) : null
	);
	let zoneLabel = $derived(
		!pace && power !== null && ftp !== null ? powerZoneLabel(power, ftp) : null
	);

	/** The power ring's fill: live value against the current target (0–150% of target). */
	let ringFraction = $derived.by(() => {
		if (pace || power === null || view.target.watts === null || view.target.watts <= 0)
			return 0;
		return Math.min(1, power / view.target.watts / 1.5);
	});

	let message = $state('');

	/** Average measured power over the current step. */
	let average = $state({ index: -1, sum: 0, count: 0 });
	let lastSeconds = -1;
	$effect(() => {
		const { index, elapsed: at } = view;
		if (average.index !== index) average = { index, sum: 0, count: 0 };
		const second = Math.floor(at);
		if (second === lastSeconds || power === null || view.paused) return;
		lastSeconds = second;
		average = { index, sum: average.sum + power, count: average.count + 1 };
	});
	let stepAverage = $derived(
		average.count ? reading(Math.round(average.sum / average.count), 'W') : '--'
	);

	/** Opt-in countdown beeps. */
	let previous: RunView | null = null;
	$effect(() => {
		const cue = countdownCue(previous, view);
		previous = view;
		if (cue && audio) play(cue);
	});
	function play(cue: 'short' | 'long') {
		if (!audio) return;
		const oscillator = audio.createOscillator();
		const gain = audio.createGain();
		oscillator.frequency.value = cue === 'long' ? 1320 : 880;
		gain.gain.value = 0.2;
		oscillator.connect(gain).connect(audio.destination);
		const now = audio.currentTime;
		oscillator.start(now);
		oscillator.stop(now + (cue === 'long' ? 0.45 : 0.12));
	}

	function act(action: WorkoutAction) {
		message = '';
		const ergNext = !view.erg;
		const result =
			action === 'pause'
				? controller.pause(!view.paused)
				: action === 'skip'
					? controller.skip()
					: action === 'back'
						? controller.back()
						: action === 'extend'
							? controller.extend()
							: action === 'harder'
								? controller.bias(1)
								: action === 'easier'
									? controller.bias(-1)
									: controller.erg(ergNext);
		if (!result.ok) message = result.error;
		else if (action === 'erg') onerg(ergNext);
	}

	function onkeydown(event: KeyboardEvent) {
		const action = workoutKey(event);
		if (!action || view.done) return;
		event.preventDefault();
		act(action);
	}

	const phaseLabel = { warmup: 'warm-up', main: 'main set', cooldown: 'cool-down' };
	let notice = $derived(
		view.done
			? 'Workout complete. Keep riding or finish and save.'
			: view.paused
				? 'Workout paused. The recording continues.'
				: snapshot.bailout.active
					? 'Low cadence: light resistance until you pedal above 60 rpm.'
					: !view.erg && !pace
						? 'ERG off: you set the resistance.'
						: ''
	);
</script>

<svelte:window {onkeydown} />

<section class="workout" aria-label="Workout">
	<!-- Header: workout name and clock -->
	<div class="head">
		<h2>{name || 'Workout'}</h2>
		<span class="clock">{elapsed(view.elapsed)} / {elapsed(view.total)}</span>
	</div>

	{#if notice}<p class="notice" role="status">{notice}</p>{/if}

	<!-- Power ring: the live value against the current target, the target marked on the track. -->
	<div class="ring-row">
		<div class="ring-container">
			<svg class="ring-svg" viewBox="0 0 200 200" aria-hidden="true">
				<circle class="ring-bg" cx="100" cy="100" r="70" />
				<circle
					class="ring-progress"
					cx="100"
					cy="100"
					r="70"
					style:stroke-dashoffset="{440 - 440 * ringFraction}"
				></circle>
				{#if !pace && view.target.watts !== null}
					<circle
						class="ring-target"
						cx="100"
						cy="100"
						r="70"
						style:stroke-dashoffset="{440 - 440 * (1 / 1.5)}"
					></circle>
				{/if}
			</svg>
			<div class="ring-center">
				<p class="ring-value">
					{liveValue}{#if liveValue !== '--'}<span class="ring-unit">{` ${pace ? 'min/km' : 'W'}`}</span>
					{/if}
				</p>
				<p class="ring-label">{pace ? 'Pace' : 'Power'}</p>
			</div>
		</div>
		{#if zoneLabel && zone !== null}
			<p class="zone" style:--zone="var(--color-zone-{zone})">
				<span class="swatch" aria-hidden="true"></span>{zoneLabel}
			</p>
		{/if}
	</div>

	<!-- Power profile card with position marker and time axis -->
	<PowerProfile {steps} index={view.index} inStep={view.inStep} unit={pace ? 'pace' : 'watts'} />

	<!-- Countdown and next step -->
	<div class="countdown-card">
		<div class="countdown-info">
			<p class="countdown-label">
				<span class="nowrap">Step {view.index + 1} of {view.count}</span>, <span class="nowrap"
					>{phaseLabel[view.phase]}</span
				>
			</p>
			<p class="countdown" class:soon={!view.done && view.remaining <= 10}>
				{elapsed(view.remaining)}
			</p>
			<p class="detail">remaining</p>
		</div>
		{#if view.next}
			<p class="next">
				Next: <strong>{targetLabel(view.next.target, unit)}</strong>{#if view.next.cadence !== null}
					at {view.next.cadence} rpm{/if}, {stepLength(view.next.seconds)}
			</p>
		{/if}
	</div>

	<!-- Target, step average and intensity -->
	<div class="target-row">
		<div class="target-facts">
			<p class="detail">
				Target {targetLabel(view.target, unit)}{#if !pace && view.target.watts !== null && view.target.percent !== null}, {view.target.percent}% FTP{/if}
			</p>
			{#if !pace && stepAverage !== '--'}
				<p class="detail">Step average {stepAverage}</p>
			{/if}
		</div>
		<div class="intensity">
			<button
				class="stepper"
				disabled={view.bias <= 75 || view.done}
				onclick={() => act('easier')}
				aria-label="Easier"
				aria-keyshortcuts="ArrowDown"
			>
				−
			</button>
			<span class="intensity-value">Intensity {view.bias}%</span>
			<button
				class="stepper"
				disabled={view.bias >= 125 || view.done}
				onclick={() => act('harder')}
				aria-label="Harder"
				aria-keyshortcuts="ArrowUp"
			>
				+
			</button>
		</div>
	</div>

	<!-- Stats snippet from the page; its own list draws the hairline above. -->
	{#if stats}
		{@render stats()}
	{/if}

	{#if message}<p role="alert" class="error">{message}</p>{/if}

	<!-- Step controls -->
	{#if !view.done}
		<div class="step-controls">
			<button class="ghost" onclick={() => act('back')} aria-keyshortcuts="ArrowLeft">
				Back
			</button>
			<button class="ghost" onclick={() => act('skip')} aria-keyshortcuts="ArrowRight">
				Skip
			</button>
			<button class="ghost" onclick={() => act('extend')} aria-keyshortcuts="+">
				+1 min
			</button>
			{#if !pace}
				<button
					class="ghost erg"
					class:on={view.erg}
					onclick={() => act('erg')}
					aria-pressed={view.erg}
					aria-keyshortcuts="E"
				>
					ERG {view.erg ? 'on' : 'off'}
				</button>
			{/if}
		</div>
	{/if}

	<!-- Bottom dock: one bold primary action per state -->
	<div class="dock">
		{#if !view.done}
			<button class="dock-btn" onclick={() => act('pause')} aria-keyshortcuts="Space">
				{view.paused ? 'Resume' : 'Pause'}
			</button>
		{/if}
		{#if finish}
			{@render finish()}
		{/if}
	</div>
</section>

<style>
	.workout {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		color: var(--color-text);
	}

	.workout p,
	.workout h2 {
		margin: 0;
		max-width: none;
	}

	/* Header */
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		padding-top: 0.25rem;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		color: var(--color-text-strong);
	}

	.clock {
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
		white-space: nowrap;
	}

	.notice {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-warn-text);
	}

	/* Power ring */
	.ring-row {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding-block: 0.25rem;
	}
	.ring-container {
		position: relative;
		width: clamp(8.75rem, 40vw, 10rem);
		aspect-ratio: 1;
	}
	.ring-svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	.ring-bg {
		fill: none;
		stroke: var(--color-border);
		stroke-width: 10;
	}
	.ring-progress {
		fill: none;
		stroke: var(--action);
		stroke-width: 10;
		stroke-linecap: round;
		stroke-dasharray: 440;
	}
	.ring-target {
		fill: none;
		stroke: var(--color-text);
		stroke-width: 2;
		stroke-dasharray: 440;
		opacity: 0.4;
	}
	.ring-center {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.15rem;
		text-align: center;
	}
	.ring-value {
		font-family: var(--cockpit-figures);
		font-size: clamp(2rem, 9vw, 2.75rem);
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
		white-space: nowrap;
	}
	.ring-unit {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-muted);
	}
	.ring-label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	/* The zone in words; its hue is a swatch beside the words, never the only cue. */
	.zone {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-text);
	}
	.swatch {
		flex: none;
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 999px;
		background: var(--zone);
	}

	/* Countdown card */
	.countdown-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 1rem;
		padding: 0.75rem 1rem;
	}
	.countdown-info {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.countdown-label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	.nowrap {
		white-space: nowrap;
	}
	.countdown {
		font-family: var(--cockpit-figures);
		font-size: clamp(2.25rem, 10vw, 3rem);
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
	}
	.countdown.soon {
		color: var(--color-danger);
	}
	.detail {
		font-size: 1rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.next {
		margin-left: auto;
		text-align: right;
		font-size: 1rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.next strong {
		color: var(--color-text);
		font-weight: 700;
	}

	/* Target row */
	.target-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}
	.target-facts {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.intensity {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-inline: auto;
	}
	.stepper {
		flex: none;
		width: 3rem;
		height: 3rem;
		padding: 0;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.stepper:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.intensity-value {
		font-size: 1rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		min-width: 8rem;
		text-align: center;
	}

	.error {
		color: var(--color-danger);
		font-size: 1rem;
	}

	/* Step controls */
	.step-controls {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
		border-top: 1px solid var(--color-border);
		padding-top: 0.75rem;
	}
	.ghost {
		min-height: 3rem;
		padding: 0.5rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.75rem;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1rem;
		font-weight: 650;
		cursor: pointer;
	}
	.ghost.erg.on {
		background: var(--color-action-soft);
		border-color: var(--action);
		color: var(--color-action-strong);
	}

	/* Dock: stacked full-width on a phone, side by side once there is room. */
	.dock {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		border-top: 1px solid var(--color-border);
		padding-top: 0.75rem;
	}
	.dock-btn {
		min-height: 3.5rem;
		padding: 0.75rem 1rem;
		border: 0;
		border-radius: 0.875rem;
		background: var(--action);
		color: var(--color-on-action);
		font-size: 1.25rem;
		font-weight: 750;
		cursor: pointer;
	}
	.dock-btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	/* The finish button comes from the page's snippet; it shares the dock. */
	.dock :global(.finish) {
		min-height: 3.5rem;
	}
	@media (min-width: 30rem) {
		.dock {
			flex-direction: row;
		}
		.dock-btn {
			flex: 2 1 0;
		}
		.dock :global(.finish) {
			flex: 1 1 0;
		}
	}
</style>
