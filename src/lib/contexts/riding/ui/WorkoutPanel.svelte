<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { reading } from '$lib/shared-kernel/units';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type {
		RunStep,
		RunView,
		WorkoutController,
		WorkoutSnapshot
	} from '../application/use-cases/RunWorkout';
	import { elapsed } from './cockpit';
	import {
		countdownCue,
		profileBars,
		profilePosition,
		stepLength,
		targetLabel,
		workoutKey,
		type WorkoutAction
	} from './workout';

	let {
		controller,
		snapshot,
		steps,
		power,
		unit,
		audio,
		onerg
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
	} = $props();

	let view = $derived(snapshot.view);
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
	let colors: Record<'bar' | 'done' | 'marker', string> | undefined;
	const readColors = () => {
		if (canvas)
			colors = cssColors(canvas, {
				bar: '--color-ride-border',
				done: '--color-ride-accent',
				marker: '--color-ride-focus'
			});
	};
	let bars = $derived(profileBars(steps));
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
		const at = profilePosition(steps, view.index, view.inStep);
		for (const bar of bars) {
			if (!bar) continue;
			context.fillStyle = bar.x1 <= at ? colors!.done : colors!.bar;
			context.beginPath();
			context.moveTo(bar.x0 * width, height);
			context.lineTo(bar.x0 * width, height - bar.y0 * height);
			context.lineTo(bar.x1 * width - 1, height - bar.y1 * height);
			context.lineTo(bar.x1 * width - 1, height);
			context.fill();
		}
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
		<p>{elapsed(view.elapsed)} / {elapsed(view.total)}</p>
	</div>
	<!-- Announce state changes only; the countdown below is not a live region. -->
	<p class="state" role="status">{notice}</p>

	<dl class="now">
		<div>
			<dt>Step left</dt>
			<dd class="countdown" class:soon={!view.done && view.remaining <= 3}>
				{elapsed(view.remaining)}
			</dd>
		</div>
		<div>
			<dt>Target</dt>
			<dd class="target">{targetLabel(view.target, unit)}</dd>
		</div>
		{#if unit === 'watts'}
			<div>
				<dt>Step average</dt>
				<dd>{stepAverage}</dd>
			</div>
		{/if}
		{#if view.cadence !== null}
			<div>
				<dt>Cadence target</dt>
				<dd>{reading(view.cadence, 'rpm')}</dd>
			</div>
		{/if}
	</dl>

	<div
		class="profile"
		role="img"
		aria-label={`Workout profile: step ${view.index + 1} of ${view.count}, ${elapsed(view.elapsed)} of ${elapsed(view.total)} done.`}
	>
		<canvas bind:this={canvas} aria-hidden="true"></canvas>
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

	{#if !view.done}
		<div class="controls steps" role="group" aria-label="Workout controls">
			<button class="secondary" aria-keyshortcuts="ArrowLeft" onclick={() => act('back')}>
				Back
			</button>
			<button class="secondary" aria-keyshortcuts="Space" onclick={() => act('pause')}>
				{view.paused ? 'Resume' : 'Pause'}
			</button>
			<button class="secondary" aria-keyshortcuts="ArrowRight" onclick={() => act('skip')}>
				Skip step
			</button>
			<button class="secondary" aria-keyshortcuts="+" onclick={() => act('extend')}>
				+1 min
			</button>
		</div>
		{#if unit === 'watts'}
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
	{/if}

	{#if unit === 'watts' && view.erg && !snapshot.bailout.sensed}
		<p class="hint">No cadence reading yet, so the low-cadence bailout is off.</p>
	{/if}
	{#if trainer}<p class="hint">{trainer}</p>{/if}
	{#if message}<p role="alert">{message}</p>{/if}
	<p class="hint keys">
		Keys: Space pause, ← back, → skip, + extend{unit === 'watts' ? ', ↑ ↓ intensity, E ERG' : ''}.
	</p>
</section>

<style>
	/* The ride stats above already draw the top divider. */
	.workout {
		margin-block: 0 1rem;
		padding-block: 0.5rem 1rem;
		border-bottom: 1px solid var(--color-ride-border);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}
	.head {
		justify-content: space-between;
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
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 1rem 1.5rem;
		margin: 0.5rem 0 1rem;
		font-variant-numeric: tabular-nums;
	}
	.now dt,
	.hint,
	.next {
		color: var(--color-ride-muted);
	}
	.now dd {
		font-size: clamp(1.5rem, 5vw, 2rem);
		font-weight: 750;
	}
	.now .countdown,
	.now .target {
		font-size: clamp(2.5rem, 10vw, 4rem);
		letter-spacing: -0.03em;
	}
	.now .target {
		color: var(--color-ride-accent);
	}
	.countdown.soon {
		color: var(--color-ride-focus);
	}
	canvas {
		display: block;
		width: 100%;
		height: 4rem;
	}
	.next {
		font-size: 1.15rem;
		font-weight: 700;
		min-height: 1.5em;
	}
	/* Ride buttons (DESIGN.md rule 4): at least 48 px, outlined; Finish stays the one bold action. */
	.controls {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
	.controls button {
		min-height: 3rem;
		font-size: 1.125rem;
		background: transparent;
		color: var(--color-ride-accent-text);
		border-color: var(--color-ride-accent);
	}
	.controls button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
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
	@media (max-width: 30rem) {
		.steps {
			grid-template-columns: repeat(2, minmax(0, 1fr));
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
