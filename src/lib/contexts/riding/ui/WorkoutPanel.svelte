<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type {
		RunStep,
		RunView,
		WorkoutController,
		WorkoutSnapshot
	} from '../application/use-cases/RunWorkout';
	import {
		elapsed,
		paceGap,
		powerGap,
		powerZone,
		powerZoneLabel,
		zoneBarPosition
	} from './cockpit';
	import {
		countdownCue,
		profileBars,
		profilePosition,
		profileTicks,
		stepLength,
		stepZones,
		targetLabel,
		workoutKey,
		type WorkoutAction
	} from './workout';
	import LivePower from './LivePower.svelte';
	import TargetCard from './TargetCard.svelte';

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
		/** The newest measured power, or null; used for the step average only. */
		power: number | null;
		unit: 'watts' | 'pace';
		/** Countdown beeps, opted into on the start form; undefined keeps the cockpit silent. */
		audio?: AudioContext;
		/** Tell the page that ERG changed, so it can show or hide the manual controls. */
		onerg: (on: boolean) => void;
		/** The newest measured speed in m/s, or null; the live number on foot. */
		speedMps?: number | null;
		/** The FTP the session started with, for the zone pill; null shows no zone. */
		ftp?: number | null;
		/** The workout's name, heading its card; blank shows "Workout". */
		name?: string;
		/** The page's ride figures, at the bottom of the hero card. */
		stats?: Snippet;
		/** The page's Finish button, placed last in the fixed control bar. */
		finish?: Snippet;
	} = $props();

	let view = $derived(snapshot.view);
	let live = $derived.by(() => {
		if (unit === 'pace')
			return {
				label: 'Pace',
				unit: 'min/km',
				value: formatPace(speedMps ? 1000 / speedMps : null).replace(/ min\/km$/, ''),
				waiting: speedMps == null ? 'Waiting for speed' : null,
				gap: paceGap(speedMps, view.target.pace),
				zone: null,
				zoneAt: null,
				bar: false
			};
		const zone = powerZone(power, ftp);
		return {
			label: 'Power',
			unit: 'W',
			value: power === null ? '--' : String(power),
			waiting: power === null ? 'Waiting for power' : null,
			gap: powerGap(power, view.target.watts),
			zone: zone === null ? null : { number: zone, label: powerZoneLabel(power, ftp)! },
			zoneAt: zoneBarPosition(power, ftp),
			// Zones need an FTP; without one the bar stays away rather than showing a guess.
			bar: ftp !== null
		};
	});
	/** "250 W · 100% FTP": the watt target and, when both are known, its share of FTP. */
	let targetDetail = $derived(
		unit === 'watts' && view.target.watts !== null && view.target.percent !== null
			? `${view.target.percent}% FTP`
			: ''
	);
	let ergPossible = $derived(steps.length > 0 && unit === 'watts');
	let message = $state('');

	/** Average measured power over the current step; seconds without power are left out. */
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

	/** Opt-in countdown beeps; the page starts the audio context from the Start tap. */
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
		if (action === 'erg' && !ergPossible) return;
		event.preventDefault();
		act(action);
	}

	// Profile strip: redrawn on each snapshot (1 Hz), never per sensor packet.
	let canvas = $state<HTMLCanvasElement>();
	let colors: Record<string, string> | undefined;
	const readColors = () => {
		if (canvas)
			colors = cssColors(canvas, {
				neutral: '--color-neutral-fill',
				marker: '--color-text',
				'1': '--color-zone-1',
				'2': '--color-zone-2',
				'3': '--color-zone-3',
				'4': '--color-zone-4',
				'5': '--color-zone-5',
				'6': '--color-zone-6',
				'7': '--color-zone-7'
			});
	};
	let bars = $derived(profileBars(steps));
	let zones = $derived(stepZones(steps, unit));
	let ticks = $derived(profileTicks(steps.reduce((sum, step) => sum + step.seconds, 0)));
	let at = $derived(profilePosition(steps, view.index, view.inStep));
	function draw() {
		if (!canvas) return;
		const context = canvas.getContext('2d');
		if (!context) return;
		if (!colors) readColors();
		const scale = globalThis.devicePixelRatio || 1;
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		if (canvas.width !== Math.round(width * scale)) canvas.width = Math.round(width * scale);
		if (canvas.height !== Math.round(height * scale)) canvas.height = Math.round(height * scale);
		context.setTransform(scale, 0, 0, scale, 0, 0);
		context.clearRect(0, 0, width, height);
		// Zone colours by step; the part already ridden is drawn lighter.
		for (const [index, bar] of bars.entries()) {
			if (!bar) continue;
			const zone = zones[index];
			context.fillStyle = zone === null ? colors!.neutral : colors![String(zone)]!;
			context.globalAlpha = bar.x1 <= at ? 0.4 : 1;
			context.beginPath();
			context.moveTo(bar.x0 * width, height);
			context.lineTo(bar.x0 * width, height - bar.y0 * height);
			context.lineTo(bar.x1 * width - 1, height - bar.y1 * height);
			context.lineTo(bar.x1 * width - 1, height);
			context.fill();
		}
		context.globalAlpha = 1;
		context.fillStyle = colors!.marker;
		context.fillRect(Math.min(width - 3, at * width - 1.5), 0, 3, height);
	}
	$effect(() => {
		void view;
		void bars;
		draw();
	});
	let unsubscribe: (() => void) | undefined;
	onMount(() => {
		unsubscribe = onColorSchemeChange(() => {
			readColors();
			draw();
		});
	});
	onDestroy(() => unsubscribe?.());

	const phaseLabel = { warmup: 'Warm-up', main: 'Main set', cooldown: 'Cool-down' };
	let notice = $derived(
		view.done
			? 'Workout complete. Keep riding or finish and save.'
			: view.paused
				? 'Workout paused. The recording continues.'
				: snapshot.bailout.active
					? `Low cadence: light resistance until you pedal above 60 rpm.`
					: !view.erg && ergPossible
						? 'ERG off: you set the resistance.'
						: ''
	);
	let trainer = $derived(
		snapshot.trainer.error
			? `The trainer did not accept the target: ${snapshot.trainer.error} Retrying.`
			: snapshot.trainer.sent
				? `Trainer: ${snapshot.trainer.sent.mode === 'erg' ? `ERG ${snapshot.trainer.sent.value} W` : `resistance ${snapshot.trainer.sent.value}%`}`
				: ''
	);
</script>

<svelte:window {onkeydown} />

<section class="workout" aria-label="Workout">
	<LivePower {...live} extra={unit === 'watts' ? `Step average ${stepAverage}` : null}>
		{#snippet target()}
			{#if !view.done && unit === 'watts'}
				<TargetCard
					label="Target"
					value={targetLabel(view.target, unit)}
					less={{
						label: 'Easier',
						keys: 'ArrowDown',
						disabled: view.bias <= 75,
						onclick: () => act('easier')
					}}
					more={{
						label: 'Harder',
						keys: 'ArrowUp',
						disabled: view.bias >= 125,
						onclick: () => act('harder')
					}}
				>
					<p class="detail">
						{targetDetail ? `${targetDetail} · ` : ''}Intensity {view.bias}%
					</p>
				</TargetCard>
			{:else}
				<TargetCard label="Target" value={targetLabel(view.target, unit)} />
			{/if}
		{/snippet}
		{@render stats?.()}
	</LivePower>

	<div class="card">
		<div class="head">
			<h2>{name || 'Workout'}</h2>
			<p class="clock">{elapsed(view.elapsed)} / {elapsed(view.total)}</p>
		</div>
		<!-- Announce state changes only; the countdown below is not a live region. -->
		<p class="state" role="status">{notice}</p>

		<div class="now">
			<div>
				<p class="step">Step {view.index + 1} of {view.count} · {phaseLabel[view.phase]}</p>
				{#if view.cadence !== null}<p class="detail">Cadence {reading(view.cadence, 'rpm')}</p>{/if}
			</div>
			<p class="countdown" class:soon={!view.done && view.remaining <= 3}>
				<span>{elapsed(view.remaining)}</span><span class="left-label">&nbsp;left</span>
			</p>
		</div>

		<div
			class="profile"
			role="img"
			aria-label={`Workout profile: step ${view.index + 1} of ${view.count}, ${elapsed(view.elapsed)} of ${elapsed(view.total)} done.`}
		>
			<canvas bind:this={canvas} aria-hidden="true"></canvas>
			<div class="axis" aria-hidden="true">
				{#each ticks as tick (tick.at)}<span style:left="{tick.at * 100}%">{tick.label}</span>{/each}
			</div>
		</div>

		<div class="next-row">
			<p class="next">
				{#if view.next}
					Next: {stepLength(view.next.seconds)} at {targetLabel(view.next.target, unit)}{view.next
						.cadence !== null
						? `, ${view.next.cadence} rpm`
						: ''}
				{:else if !view.done}
					Last step
				{/if}
			</p>
			{#if trainer}<p class="hint">{trainer}</p>{/if}
		</div>

		{#if unit === 'watts' && view.erg && !snapshot.bailout.sensed}
			<p class="hint">No cadence reading yet, so the low-cadence bailout is off.</p>
		{/if}
		{#if message}<p role="alert">{message}</p>{/if}

		{#if !view.done}
			<div class="steps" role="group" aria-label="Step controls">
				<button class="soft" aria-keyshortcuts="ArrowLeft" onclick={() => act('back')}>Back</button>
				<button class="soft" aria-keyshortcuts="ArrowRight" onclick={() => act('skip')}>Skip</button>
				<button class="soft" aria-keyshortcuts="+" onclick={() => act('extend')}>+1 min</button>
				{#if unit === 'watts'}
					<button
						class="soft"
						aria-keyshortcuts="E"
						aria-pressed={view.erg}
						onclick={() => act('erg')}
					>
						ERG {view.erg ? 'on' : 'off'}
					</button>
				{/if}
			</div>
		{/if}
		<p class="hint keys">
			Keys: Space pause, ← back, → skip, + extend{unit === 'watts' ? ', ↑ ↓ intensity, E ERG' : ''}.
		</p>
	</div>

	<!-- One fixed dock of large controls; Pause is the single bold action. -->
	<div class="bar" role="group" aria-label="Workout controls">
		{#if !view.done}
			<button class="pause" aria-keyshortcuts="Space" onclick={() => act('pause')}>
				{view.paused ? 'Resume' : 'Pause'}
			</button>
		{/if}
		{@render finish?.()}
	</div>
</section>

<style>
	/* One phone screen (DESIGN.md rule 4): tight gaps, sizes that shrink with the screen height. */
	.workout {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		margin-block: 0 0.5rem;
	}
	.workout p,
	.workout h2 {
		margin: 0;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		padding: 0.6rem clamp(0.875rem, 3.5vw, 1.25rem);
		border: 1px solid var(--color-border);
		border-radius: 1.25rem;
		background: var(--color-surface);
	}
	.head,
	.next-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 0.75rem;
	}
	h2 {
		font-size: 1.15rem;
		font-weight: 750;
		line-height: 1.3;
	}
	.clock {
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
	}
	.state {
		font-weight: 700;
	}
	.now {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.now > div {
		min-width: 0;
	}
	.step,
	.countdown {
		font-family: var(--cockpit-figures);
		font-style: italic;
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
	.step {
		font-size: clamp(1.25rem, 5.5vw, 2rem);
		text-transform: uppercase;
	}
	.countdown {
		flex: none;
		font-size: clamp(2.5rem, min(13vw, 6.5dvh), 4.5rem);
		letter-spacing: -0.02em;
	}
	.left-label {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-style: normal;
		font-weight: 600;
		letter-spacing: 0;
		color: var(--color-muted);
	}
	.countdown.soon {
		color: var(--color-danger);
	}
	.detail,
	.hint {
		color: var(--color-muted);
	}
	.detail {
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
	.profile {
		position: relative;
		padding-bottom: 1.2rem;
	}
	canvas {
		display: block;
		width: 100%;
		height: clamp(2rem, 4dvh, 4.5rem);
		border-radius: 0.75rem;
		background: var(--color-surface-sunken);
	}
	.axis {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 1.1rem;
		font-size: 0.85rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.axis span {
		position: absolute;
	}
	.next {
		font-size: 1.1rem;
		font-weight: 700;
	}
	/* Ride buttons (DESIGN.md rule 4): 48 px, pills a gloved thumb can hit. */
	.steps {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.5rem, 1fr));
		gap: 0.5rem;
	}
	.soft,
	.bar :global(button) {
		min-height: 3rem;
		padding-inline: 0.5rem;
		border-radius: 999px;
		font-size: 1rem;
		font-weight: 700;
	}
	.soft {
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border: 1px solid var(--color-control-border);
	}
	.soft[aria-pressed='true'] {
		border-width: 2px;
		border-color: var(--action);
	}
	/* The dock stays at the bottom of the screen while the page scrolls. */
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 2;
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: 0.5rem;
		padding: 0.4rem;
		margin-bottom: env(safe-area-inset-bottom);
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-surface);
	}
	.bar > :global(:only-child) {
		grid-column: 1 / -1;
	}
	.bar .pause {
		min-height: 3.25rem;
		font-family: var(--cockpit-figures);
		font-size: 1.5rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.bar :global(.finish) {
		min-height: 3.25rem;
	}
	.keys {
		font-size: 1rem;
	}
	/* Phones: no keyboard and no room for the time axis; the profile keeps its text summary. */
	@media (max-width: 30rem) {
		.keys,
		.axis {
			display: none;
		}
		.profile {
			padding-bottom: 0;
		}
	}
</style>
