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
	 * The Sufferfest-style workout panel: a power ring, the session's power profile with a
	 * position marker, a large countdown, target and intensity, and step controls. All colours
	 * come from the active scheme's tokens.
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

	const phaseLabel = { warmup: 'Warm-up', main: 'Main set', cooldown: 'Cool-down' };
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

<section class="suffer-workout" aria-label="Workout">
	<!-- Header: workout name and clock -->
	<div class="head">
		<h2>{name || 'Workout'}</h2>
		<span class="clock">{elapsed(view.elapsed)} / {elapsed(view.total)}</span>
	</div>

	{#if notice}<p class="notice" role="status">{notice}</p>{/if}

	<!-- Power ring -->
	<div class="ring-row">
		<div class="ring-container">
			<svg class="ring-svg" viewBox="0 0 200 200">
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
				<div class="ring-value">{liveValue}</div>
				<div class="ring-unit">{pace ? 'min/km' : 'W'}</div>
				<div class="ring-label">{pace ? 'Pace' : 'Power'}</div>
			</div>
		</div>
		{#if zoneLabel}
			<div class="zone-pill" style:--zone="var(--color-zone-{zone})">{zoneLabel}</div>
		{/if}
	</div>

	<!-- Power profile with position marker -->
	<PowerProfile {steps} index={view.index} inStep={view.inStep} unit={pace ? 'pace' : 'watts'} />

	<!-- Current status line -->
	<div class="current-status">
		<strong>{elapsed(view.elapsed)}</strong>
		<span class="sep">·</span>
		<strong>{liveValue}{pace ? '' : ' W'}</strong>
		{#if zoneLabel}
			<span class="sep">·</span>
			<strong>{zoneLabel.split(' ')[0]}</strong>
		{/if}
		{#if !pace && stepAverage !== '--'}
			<span class="sep">·</span>
			<span class="avg">Avg {stepAverage}</span>
		{/if}
	</div>

	<!-- Countdown and next step -->
	<div class="countdown-section">
		<div class="countdown-info">
			<span class="countdown-label">Step {view.index + 1} of {view.count} · {phaseLabel[view.phase]}</span>
			<span class="countdown" class:soon={!view.done && view.remaining <= 10}>
				{elapsed(view.remaining)}
			</span>
		</div>
		{#if view.next}
			<div class="next-step">
				<span class="next-label">Next</span>
				<strong>{targetLabel(view.next.target, unit)}</strong>
				{#if view.next.cadence !== null}
					<span class="next-detail">{view.next.cadence} rpm · </span>
				{/if}
				<span class="next-detail">{stepLength(view.next.seconds)}</span>
			</div>
		{/if}
	</div>

	<!-- Target and intensity controls -->
	<div class="target-row">
		<span class="target-label">Target</span>
		<strong class="target-value">{targetLabel(view.target, unit)}</strong>
		{#if view.target.percent !== null && !pace}
			<span class="target-detail">{view.target.percent}% FTP</span>
		{/if}
		<div class="intensity-controls">
			<button
				class="intensity-btn"
				disabled={view.bias <= 75 || view.done}
				onclick={() => act('easier')}
				aria-label="Easier"
			>
				−
			</button>
			<span class="intensity-value">Intensity {view.bias}%</span>
			<button
				class="intensity-btn"
				disabled={view.bias >= 125 || view.done}
				onclick={() => act('harder')}
				aria-label="Harder"
			>
				+
			</button>
		</div>
	</div>

	<!-- Stats snippet from the page -->
	{#if stats}
		<div class="stats-slot">{@render stats()}</div>
	{/if}

	{#if message}<p role="alert" class="error">{message}</p>{/if}

	<!-- Step controls -->
	{#if !view.done}
		<div class="step-controls">
			<button class="step-btn" onclick={() => act('back')} aria-keyshortcuts="ArrowLeft">
				← Back
			</button>
			<button class="step-btn" onclick={() => act('skip')} aria-keyshortcuts="ArrowRight">
				Skip →
			</button>
			<button class="step-btn" onclick={() => act('extend')} aria-keyshortcuts="+">
				+1 min
			</button>
			{#if !pace}
				<button
					class="step-btn erg"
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

	<!-- Bottom dock -->
	<div class="dock">
		{#if !view.done}
			<button class="dock-btn pause" onclick={() => act('pause')} aria-keyshortcuts="Space">
				{view.paused ? 'Resume' : 'Pause'}
			</button>
		{/if}
		{#if finish}
			{@render finish()}
		{/if}
	</div>
</section>

<style>
	.suffer-workout {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		color: var(--color-text);
	}

	.suffer-workout p,
	.suffer-workout h2 {
		margin: 0;
	}

	/* Header */
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}

	h2 {
		font-size: 1.15rem;
		font-weight: 750;
		color: var(--color-text-strong);
	}

	.clock {
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
	}

	.notice {
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-warn-text, var(--color-muted));
	}

	/* Power ring row */
	.ring-row {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
	}

	.ring-container {
		position: relative;
		width: 140px;
		height: 140px;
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
		transition: stroke-dashoffset 0.3s ease;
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
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		text-align: center;
	}

	.ring-value {
		font-size: 2.5rem;
		font-weight: 800;
		font-style: italic;
		line-height: 1;
		color: var(--color-text-strong);
		font-variant-numeric: tabular-nums;
	}

	.ring-unit {
		font-size: 0.875rem;
		color: var(--color-muted);
	}

	.ring-label {
		font-size: 0.6rem;
		text-transform: uppercase;
		letter-spacing: 0.2em;
		color: var(--color-muted);
		margin-top: 0.15rem;
	}

	/* Zone pill */
	.zone-pill {
		padding: 0.2rem 0.6rem;
		border: 2px solid var(--zone);
		border-radius: 999px;
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--color-text);
	}

	/* Current status line */
	.current-status {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: var(--color-muted);
		flex-wrap: wrap;
	}

	.current-status strong {
		color: var(--color-text);
		font-weight: 700;
	}

	.sep {
		color: var(--color-border);
	}

	.avg {
		font-size: 0.75rem;
	}

	/* Countdown section */
	.countdown-section {
		display: flex;
		justify-content: space-between;
		align-items: center;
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
		font-size: 0.7rem;
		color: var(--color-muted);
	}

	.countdown {
		font-size: 2rem;
		font-weight: 800;
		color: var(--color-text-strong);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	.countdown.soon {
		color: var(--color-danger);
	}

	.next-step {
		text-align: right;
	}

	.next-label {
		display: block;
		font-size: 0.65rem;
		color: var(--color-muted);
		text-transform: uppercase;
	}

	.next-step strong {
		display: block;
		color: var(--color-text);
		font-size: 0.875rem;
	}

	.next-detail {
		font-size: 0.7rem;
		color: var(--color-muted);
	}

	/* Target row */
	.target-row {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.target-label {
		color: var(--color-muted);
		text-transform: uppercase;
		font-size: 0.7rem;
	}

	.target-value {
		color: var(--color-text-strong);
		font-weight: 700;
		font-size: 1.125rem;
	}

	.target-detail {
		color: var(--color-muted);
		font-size: 0.75rem;
	}

	.intensity-controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-left: 0.5rem;
	}

	.intensity-btn {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.125rem;
		font-weight: 700;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.intensity-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.intensity-value {
		font-size: 0.75rem;
		color: var(--color-muted);
		min-width: 80px;
		text-align: center;
	}

	/* Stats slot */
	.stats-slot {
		width: 100%;
	}

	/* Step controls */
	.step-controls {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
	}

	.step-btn {
		padding: 0.75rem 0.5rem;
		min-height: 48px;
		border: 1px solid var(--color-control-border);
		border-radius: 0.5rem;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
	}

	.step-btn.erg.on {
		background: var(--action);
		color: var(--color-on-action);
		border-color: var(--action);
	}

	.error {
		color: var(--color-danger);
		font-size: 0.875rem;
		text-align: center;
	}

	/* Dock */
	.dock {
		display: flex;
		gap: 0.75rem;
	}

	.dock-btn {
		flex: 1;
		padding: 1rem;
		min-height: 56px;
		border: none;
		border-radius: 999px;
		font-size: 1.125rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		cursor: pointer;
	}

	.dock-btn.pause {
		background: var(--action);
		color: var(--color-on-action);
	}

	/* Reduced motion */
	@media (prefers-reduced-motion: reduce) {
		.ring-progress {
			transition: none;
		}
	}
</style>
