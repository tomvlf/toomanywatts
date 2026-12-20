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
	 * The workout panel: the session's power profile with a position marker, then a two-field
	 * computer screen — live power against its target on the left, the step countdown and the
	 * next step on the right — with the ride figures and controls below. All colours come from
	 * the active scheme's tokens; no motion, per DESIGN.md rule 4.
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

	<!-- Power profile with position marker -->
	<PowerProfile {steps} index={view.index} inStep={view.inStep} unit={pace ? 'pace' : 'watts'} />

	<!-- The two fields a rider glances at: power against target, and the step clock. -->
	<div class="hero">
		<div class="field">
			<p class="field-label">{pace ? 'Pace' : 'Power'}</p>
			<p class="field-value">
				{liveValue}{#if liveValue !== '--'}<span class="field-unit">{` ${pace ? 'min/km' : 'W'}`}</span>
				{/if}
			</p>
			{#if zoneLabel && zone !== null}
				<p class="zone" style:--zone="var(--color-zone-{zone})">
					<span class="swatch" aria-hidden="true"></span>{zoneLabel}
				</p>
			{/if}
			<p class="detail">
				Target {targetLabel(view.target, unit)}{#if !pace && view.target.watts !== null && view.target.percent !== null}, {view.target.percent}% FTP{/if}
			</p>
			{#if !pace && stepAverage !== '--'}
				<p class="detail">Step average {stepAverage}</p>
			{/if}
		</div>
		<div class="field">
			<p class="field-label">
				<span class="nowrap">Step {view.index + 1} of {view.count}</span>, <span class="nowrap"
					>{phaseLabel[view.phase]}</span
				>
			</p>
			<p class="field-value countdown" class:soon={!view.done && view.remaining <= 10}>
				{elapsed(view.remaining)}
			</p>
			<p class="detail">remaining</p>
			{#if view.next}
				<p class="detail">
					Next: {targetLabel(view.next.target, unit)}{#if view.next.cadence !== null} at {view.next.cadence} rpm{/if}, {stepLength(view.next.seconds)}
				</p>
			{/if}
		</div>
	</div>

	<!-- Stats snippet from the page -->
	{#if stats}
		<div class="stats-slot">{@render stats()}</div>
	{/if}

	{#if message}<p role="alert" class="error">{message}</p>{/if}

	<!-- Intensity and step controls -->
	<div class="controls">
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
	</div>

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
		padding-block: 0.25rem 0.75rem;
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
		padding-bottom: 0.75rem;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-warn-text);
	}

	/* Two-field computer screen, divided by a hairline. */
	.hero {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0 1.25rem;
		padding-block: 0.75rem;
		border-top: 1px solid var(--color-border);
	}
	.field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.field + .field {
		border-left: 1px solid var(--color-border);
		padding-left: 1.25rem;
	}
	.field-label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	.nowrap {
		white-space: nowrap;
	}
	.field-value {
		font-family: var(--cockpit-figures);
		font-size: clamp(2.75rem, 13vw, 5rem);
		font-weight: 800;
		line-height: 0.95;
		letter-spacing: -0.01em;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
		white-space: nowrap;
	}
	.field-unit {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-muted);
	}
	.countdown.soon {
		color: var(--color-danger);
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
	.detail {
		font-size: 1rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}

	/* Stats slot */
	.stats-slot {
		border-top: 1px solid var(--color-border);
		padding-top: 0.75rem;
	}

	.error {
		color: var(--color-danger);
		font-size: 1rem;
		padding-top: 0.5rem;
	}

	/* Controls */
	.controls {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		border-top: 1px solid var(--color-border);
		padding-block: 0.75rem;
	}
	.intensity {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1rem;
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
	.step-controls {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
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
