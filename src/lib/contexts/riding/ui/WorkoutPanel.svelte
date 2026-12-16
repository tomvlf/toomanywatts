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
	import { elapsed, paceGap, powerGap, powerZoneLabel } from './cockpit';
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
		/** The page's Finish button, placed last in the fixed control bar. */
		finish?: Snippet;
	} = $props();


	let view = $derived(snapshot.view);
	let live = $derived(
		unit === 'watts'
			? {
					label: 'Power',
					value: reading(power, 'W'),
					waiting: power === null ? 'Waiting for power' : null,
					gap: powerGap(power, view.target.watts),
					zone: powerZoneLabel(power, ftp)
				}
			: {
					label: 'Pace',
					value: formatPace(speedMps ? 1000 / speedMps : null),
					waiting: speedMps == null ? 'Waiting for speed' : null,
					gap: paceGap(speedMps, view.target.pace),
					zone: null
				}
	);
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
	<div class="head">
		<p>Step {view.index + 1} of {view.count} · {phaseLabel[view.phase]}</p>
		<p>{elapsed(Math.max(0, view.total - view.elapsed))} left of {elapsed(view.total)}</p>
	</div>
	<!-- Announce state changes only; the countdown below is not a live region. -->
	<p class="state" role="status">{notice}</p>

	<div class="now">
		<dl>
			<div>
				<dt>Step left</dt>
				<dd class="countdown" class:soon={!view.done && view.remaining <= 3}>
					{elapsed(view.remaining)}
				</dd>
			</div>
			<div>
				<dt>Target</dt>
				<dd class="target">{targetLabel(view.target, unit)}</dd>
				{#if targetDetail}<dd class="detail">{targetDetail}</dd>{/if}
				{#if view.cadence !== null}<dd class="detail">{reading(view.cadence, 'rpm')}</dd>{/if}
				{#if unit === 'watts'}<dd class="detail">Step average {stepAverage}</dd>{/if}
			</div>
		</dl>
		<LivePower {...live} />
	</div>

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

	<div
		class="profile"
		role="img"
		aria-label={`Workout profile: step ${view.index + 1} of ${view.count}, ${elapsed(view.elapsed)} of ${elapsed(view.total)} done.`}
	>
		<canvas bind:this={canvas} aria-hidden="true"></canvas>
		<span class="now-label" aria-hidden="true" style:left="{at * 100}%"
			style:transform="translateX(-{Math.round(at * 100)}%)">Now</span>
		<div class="axis" aria-hidden="true">
			{#each ticks as tick (tick.at)}<span style:left="{tick.at * 100}%">{tick.label}</span>{/each}
		</div>
	</div>

	{#if !view.done && unit === 'watts'}
		<div class="controls intensity" role="group" aria-label="Intensity">
			<button
				class="secondary"
				aria-keyshortcuts="ArrowDown"
				disabled={view.bias <= 75}
				onclick={() => act('easier')}
			>
				Easier
			</button>
			<p class="bias">Intensity {view.bias}%</p>
			<button
				class="secondary"
				aria-keyshortcuts="ArrowUp"
				disabled={view.bias >= 125}
				onclick={() => act('harder')}
			>
				Harder
			</button>
			<button
				class="secondary"
				aria-keyshortcuts="E"
				aria-pressed={view.erg}
				onclick={() => act('erg')}
			>
				ERG {view.erg ? 'on' : 'off'}
			</button>
		</div>
	{/if}

	{#if unit === 'watts' && view.erg && !snapshot.bailout.sensed}
		<p class="hint">No cadence reading yet, so the low-cadence bailout is off.</p>
	{/if}
	{#if trainer}<p class="hint">{trainer}</p>{/if}
	{#if message}<p role="alert">{message}</p>{/if}
	<p class="hint keys">
		Keys: Space pause, ← back, → skip, + extend{unit === 'watts' ? ', ↑ ↓ intensity, E ERG' : ''}.
	</p>

	<!-- One fixed bar of 48 px controls; Finish stays the single bold action. -->
	<div class="bar" role="group" aria-label="Workout controls">
		{#if !view.done}
			<button class="secondary" aria-keyshortcuts="ArrowLeft" onclick={() => act('back')}>
				Back
			</button>
			<button class="secondary" aria-keyshortcuts="Space" onclick={() => act('pause')}>
				{view.paused ? 'Resume' : 'Pause'}
			</button>
			<button class="secondary" aria-keyshortcuts="ArrowRight" onclick={() => act('skip')}>
				Skip
			</button>
			<button class="secondary" aria-keyshortcuts="+" onclick={() => act('extend')}>
				+1 min
			</button>
		{/if}
		{@render finish?.()}
	</div>
</section>

<style>
	.workout {
		margin-block: 0 1rem;
		padding-block: 0.25rem 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 0.75rem;
		font-size: 1.15rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.head p,
	.now dd,
	.bias {
		margin: 0;
	}
	.state {
		min-height: 1.5em;
		margin: 0.25rem 0;
		font-weight: 700;
	}
	.now {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 1rem 1.5rem;
		align-items: start;
		margin: 0.25rem 0 0.75rem;
	}
	.now dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem 1.5rem;
		margin: 0;
		font-variant-numeric: tabular-nums;
	}
	.now dt,
	.hint {
		color: var(--color-muted);
	}
	.now .countdown,
	.now .target {
		font-size: clamp(2.5rem, 10vw, 4.5rem);
		font-weight: 750;
		line-height: 1.1;
		letter-spacing: -0.03em;
	}
	.countdown.soon {
		color: var(--color-danger);
	}
	.detail {
		font-weight: 650;
		color: var(--color-muted);
	}
	.next {
		font-size: 1.2rem;
		font-weight: 700;
		min-height: 1.5em;
		margin: 0.25rem 0 0.5rem;
	}
	.profile {
		position: relative;
		padding-bottom: 1.4rem;
	}
	canvas {
		display: block;
		width: 100%;
		height: 5rem;
	}
	.now-label {
		position: absolute;
		top: -1.3rem;
		font-size: 0.85rem;
		font-weight: 700;
	}
	.axis {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 1.2rem;
		font-size: 0.85rem;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.axis span {
		position: absolute;
	}
	.profile {
		margin-top: 1.5rem;
	}
	/* Ride buttons (DESIGN.md rule 4): at least 48 px. */
	.controls,
	.bar {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
	.controls button,
	.bar :global(button) {
		min-height: 3rem;
		font-size: 1.125rem;
	}
	.controls button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	/* The control bar stays at the bottom of the screen while the page scrolls. */
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 2;
		grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
		padding: 0.75rem 0 calc(0.75rem + env(safe-area-inset-bottom));
		background: var(--color-surface);
		border-top: 1px solid var(--color-control-border);
	}
	.bias {
		align-self: center;
		text-align: center;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
	}
	.keys {
		font-size: 1rem;
	}
	@media (max-width: 40rem) {
		.now {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 30rem) {
		.bar {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		/* Five controls on two columns: Finish takes the last row. */
		.bar > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
		.intensity {
			grid-template-columns: 1fr auto 1fr;
		}
		.intensity [aria-pressed] {
			grid-column: 1 / -1;
		}
		/* Phones rarely have a keyboard; keep the screen to one view. */
		.keys {
			display: none;
		}
	}
</style>
