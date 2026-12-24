<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/gabarito';
	import { stepRoles } from '../../application/queries/workout-steps';
	import type { RunView } from '../../application/use-cases/RunWorkout';
	import type { RideSession } from '../ride-session.svelte';
	import { countdownCue, workoutKey, type WorkoutAction } from '../workout';
	import { wattSlack, type Reading } from './record';
	import { noteOf, paceSlack, workoutView } from './live-view';
	import { workoutDisc } from './ride-pieces';
	import RecordDisc from './RecordDisc.svelte';
	import PausePanel from './PausePanel.svelte';
	import Icon from './Icon.svelte';

	/**
	 * The riding screen for a workout: the record with the prescription around its rim and the
	 * ridden line engraved in the vinyl, the power label against its target ring, the step's
	 * title and what comes next, the time left large, cadence, heart and time to go, the step
	 * buttons beside Pause, and the intensity slider. All texts come from live-view.ts; this
	 * component only renders them and forwards the rider's actions.
	 */
	let {
		session,
		pace,
		onfinish,
		onoptions
	}: {
		session: RideSession;
		/** Running: pace and spm instead of watts and rpm. */
		pace: boolean;
		/** The workout is over (or the rider paused) and asked to finish; gets the ridden line. */
		onfinish: (trace: readonly { x: number; value: number | null }[]) => void;
		/** Open the sensors and options sheet. */
		onoptions: () => void;
	} = $props();

	let snapshot = $derived(session.snapshot);
	let view = $derived(snapshot?.view ?? null);
	let steps = $derived(session.steps);
	let roles = $derived(stepRoles(steps));
	let live = $derived(session.live);

	let disc = $derived(
		view
			? workoutDisc(steps, view.durations, session.ftp, {
					index: view.index,
					inStep: view.inStep
				})
			: null
	);

	// The last three recorded seconds' power, for the label's reading; and one groove point per
	// recorded second. Plain arrays: only `count` is reactive, so long rides stay cheap.
	let recent: (number | null)[] = [];
	let points: { x: number; value: number | null }[] = [];
	let count = $state(0);
	let tick = $state(0);
	let lastSeconds = -1;

	$effect(() => {
		const current = live;
		const now = view;
		const plate = disc;
		if (!now || !plate || !current.sample || current.seconds === lastSeconds) return;
		lastSeconds = current.seconds;
		const sample = current.sample;
		recent.push(sample.power);
		if (recent.length > 3) recent.shift();
		tick++;
		// The engraved line stops at the end of the workout; the label keeps reading.
		if (now.done) return;
		points.push({
			x: plate.at ?? current.seconds,
			value: pace ? sample.speedMps : sample.power
		});
		count = points.length;
	});

	/** The label's reading: the mean power of the last three recorded seconds that have one. */
	let power = $derived.by(() => {
		void tick;
		const values = recent.filter((value) => value !== null);
		return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
	});

	let model = $derived(
		view
			? workoutView({
					pace,
					view,
					steps,
					roles,
					power,
					speedMps: live.sample?.speedMps ?? null,
					cadence: live.sample?.cadence ?? null,
					hr: live.sample?.hr ?? null,
					seconds: live.seconds,
					resistance: session.command === 'resistance' ? session.target : null
				})
			: null
	);

	/** What the label's dial follows; null while there is no reading, so nothing looks on target. */
	let dialReading = $derived.by((): Reading | null => {
		if (!view || !model?.label.ring) return null;
		const target = view.target;
		if (target.watts !== null) return power === null ? null : { value: power, target: target.watts };
		if (target.pace !== null) {
			const speed = live.sample?.speedMps;
			return speed ? { value: 1000 / speed, target: target.pace } : null;
		}
		return null;
	});

	/** The threshold the engraved line's heights are measured against. */
	let threshold = $derived(
		pace
			? session.thresholds?.paceSeconds
				? 1000 / session.thresholds.paceSeconds
				: null
			: session.ftp
	);

	/** An action the engine refused; gone after the next action. */
	let refused = $state('');

	let note = $derived(
		noteOf({
			error: session.error,
			trainer: snapshot?.trainer.error ? `Trainer: ${snapshot.trainer.error}` : null,
			refused,
			bailout: snapshot?.bailout.active ? 'workout' : null,
			waitingGps: session.mode === 'outdoor' && live.fixes === 0 && !session.paused,
			autoPaused: live.paused && !session.paused,
			workoutNotice: session.workoutNotice,
			controllerNotice: session.controllerNotice,
			ergOff: !!view && !view.erg && !pace,
			gearsEnd: null,
			status: session.status
		})
	);

	/** Opt-in countdown beeps. */
	let previous: RunView | null = null;
	$effect(() => {
		if (!view) return;
		const cue = countdownCue(previous, view);
		previous = view;
		if (cue && session.audio) play(cue);
	});
	function play(cue: 'short' | 'long') {
		const audio = session.audio;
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
		refused = '';
		if (action === 'pause') {
			void session.pause();
			return;
		}
		const workout = session.workout;
		if (!workout || !view) return;
		const result =
			action === 'skip'
				? workout.skip()
				: action === 'back'
					? workout.back()
					: action === 'extend'
						? workout.extend()
						: action === 'harder'
							? workout.bias(1)
							: action === 'easier'
								? workout.bias(-1)
								: workout.erg(!view.erg);
		if (!result.ok) refused = result.error;
		else if (action === 'erg') {
			if (view.erg) session.manualResistance();
			else session.status = '';
		}
	}

	let sliderEl = $state<HTMLInputElement | null>(null);

	/** The pause panel covers the screen while paused, and asks when a leave was attempted. */
	let panelOpen = $derived(session.paused || session.confirmDiscard);

	function onkeydown(event: KeyboardEvent) {
		// The pause panel owns the keys while it is open; its buttons are focused.
		if (panelOpen || !view || view.done) return;
		// Space pauses every ride, even with the slider focused.
		if (event.key === ' ' && event.target === sliderEl) {
			event.preventDefault();
			void session.pause();
			return;
		}
		const action = workoutKey(event);
		if (!action) return;
		event.preventDefault();
		act(action);
	}

	/** The intensity slider sends on release, as one change against the current bias. */
	function intensityChanged(event: Event) {
		const workout = session.workout;
		if (!workout || !view) return;
		const value = Number((event.target as HTMLInputElement).value);
		const delta = value - view.bias;
		if (!delta) return;
		const result = workout.bias(delta);
		if (!result.ok) refused = result.error;
	}

	/** The resistance slider hands the trainer to the rider at the chosen value, on release. */
	function resistanceChanged(event: Event) {
		session.command = 'resistance';
		session.target = Number((event.target as HTMLInputElement).value);
		void session.apply();
	}

	/** The slider's fill, as a share of its range. */
	function fill(value: number, min: number, max: number): string {
		return `${((value - min) / (max - min)) * 100}%`;
	}
</script>

<svelte:window {onkeydown} />

{#if model && disc && view}
	<div class="record">
		<div class="disc-cell" inert={panelOpen}>
			<RecordDisc
				{disc}
				ring={model.label.ring}
				reading={dialReading}
				slack={pace ? paceSlack : wattSlack}
				label={{ value: model.label.value, sub: model.label.sub }}
				history={points}
				{count}
				{threshold}
				bias={view.bias}
			/>
		</div>
		<p class="note" role={note?.alert ? 'alert' : 'status'} inert={panelOpen}>
			{note?.text ?? ''}
		</p>
		<div class="track" inert={panelOpen}>
			<div class="aim">
				<h2>{model.title}</h2>
				<p class:off={model.subStrong}>{model.sub}</p>
			</div>
			<p class="big">
				{model.big.value}{#if model.big.unit}<small>{model.big.unit}</small>{/if}
			</p>
		</div>
		<dl class="duo" inert={panelOpen}>
			{#each model.figures as figure (figure.label)}
				<div>
					<dt>{figure.label}</dt>
					<dd>{figure.value}</dd>
				</div>
			{/each}
		</dl>
		<div class="deck" inert={panelOpen}>
			{#each model.buttons as button (button.action)}
				<button
					type="button"
					class="key"
					class:plus={button.action === 'more'}
					aria-label={button.name}
					aria-keyshortcuts={button.keys || undefined}
					onclick={() =>
						act(button.action === 'back' ? 'back' : button.action === 'skip' ? 'skip' : 'extend')}
				>
					{#if button.action === 'back'}<Icon name="back" />{/if}
					{#if button.action === 'skip'}<Icon name="skip" />{/if}
					{#if button.action === 'more'}{button.label}{/if}
				</button>
			{/each}
			<button
				type="button"
				class="main"
				aria-label={model.large.name}
				aria-keyshortcuts={model.large.keys || undefined}
				onclick={() => (model.large.action === 'finish' ? onfinish(points) : act('pause'))}
			>
				{#if model.large.action === 'finish'}<Icon name="flag" size={36} />{:else}<Icon
						name="pause"
						size={36}
					/>{/if}
			</button>
		</div>
		{#if model.slider}
			<div class="vol" inert={panelOpen}>
				<label for="record-slider">{model.slider.label}</label>
				<input
					id="record-slider"
					bind:this={sliderEl}
					type="range"
					min={model.slider.min}
					max={model.slider.max}
					step={model.slider.step}
					value={model.slider.value ?? model.slider.min}
					style:--at={fill(model.slider.value ?? model.slider.min, model.slider.min, model.slider.max)}
					onchange={model.slider.action === 'intensity' ? intensityChanged : resistanceChanged}
				/>
				<output for="record-slider">
					{model.slider.value === null ? '--' : `${model.slider.value}%`}
				</output>
			</div>
		{/if}
		{#if panelOpen}
			<PausePanel {session} onfinish={() => onfinish(points)} {onoptions} />
		{/if}
	</div>
{/if}

<style>
	.record {
		container: record / size;
		position: relative;
		height: 100%;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto auto auto auto auto;
		gap: 0.875rem;
		padding: 0.5rem 1.375rem calc(1.125rem + env(safe-area-inset-bottom));
		background: var(--color-record-bg);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		/* The app's own components read these tokens; the record repaints them for itself. */
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-surface: var(--color-record-panel);
		--color-border: var(--color-record-soft);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.disc-cell {
		position: relative;
		min-height: 0;
	}
	.note {
		margin: 0;
		min-height: 2.5rem;
		font-size: 1rem;
		line-height: 1.25;
		color: var(--color-record-muted);
		text-align: center;
	}
	.note[role='alert'] {
		color: var(--color-record-bad);
	}
	.track {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 1rem;
	}
	.track h2 {
		margin: 0;
		font-size: 1.6875rem;
		line-height: 1.1;
		font-weight: 650;
	}
	.track .aim p {
		margin: 0;
		font-size: 1.125rem;
		line-height: 1.3;
		color: var(--color-record-muted);
	}
	.track .aim p.off {
		color: var(--color-record-ink);
		font-weight: 700;
	}
	.big {
		margin: 0;
		font-size: min(17cqw, 9cqh);
		line-height: 0.86;
		font-weight: 700;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}
	.big small {
		font-size: 0.45em;
		margin-left: 0.12em;
		letter-spacing: 0;
	}
	.duo {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin: 0;
		font-size: 1.125rem;
		color: var(--color-record-muted);
	}
	.duo div {
		display: flex;
		align-items: baseline;
		gap: 0.375rem;
	}
	.duo dt {
		font-weight: 400;
	}
	.duo dd {
		margin: 0;
		color: var(--color-record-ink);
		font-size: 1.5rem;
		font-weight: 650;
	}
	.deck {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.875rem;
	}
	.deck button {
		width: 4.25rem;
		height: 4.25rem;
		border-radius: 2.125rem;
		border: 0;
		display: grid;
		place-items: center;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		cursor: pointer;
	}
	.deck button:active {
		background: var(--color-record-key-down);
	}
	.deck button.plus {
		width: 3.75rem;
		height: 3rem;
		font-size: 1.0625rem;
		font-weight: 650;
		background: none;
	}
	.deck button.plus:active {
		background: var(--color-record-key);
	}
	.deck button.main {
		width: 5.75rem;
		height: 5.75rem;
		border-radius: 2.875rem;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
	}
	.deck button:focus-visible,
	.vol input:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	.vol {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.875rem;
		font-size: 1.125rem;
		font-weight: 600;
		min-height: 3rem;
	}
	.vol output {
		min-width: 3.5rem;
		text-align: right;
	}
	.vol input {
		appearance: none;
		width: 100%;
		height: 3rem;
		margin: 0;
		background: none;
		cursor: pointer;
	}
	.vol input::-webkit-slider-runnable-track {
		height: 0.625rem;
		border-radius: 0.3125rem;
		background: linear-gradient(
			90deg,
			var(--color-record-ink) var(--at),
			var(--color-record-soft) var(--at)
		);
	}
	.vol input::-moz-range-track {
		height: 0.625rem;
		border-radius: 0.3125rem;
		background: linear-gradient(
			90deg,
			var(--color-record-ink) var(--at),
			var(--color-record-soft) var(--at)
		);
	}
	.vol input::-webkit-slider-thumb {
		appearance: none;
		width: 2rem;
		height: 2rem;
		margin-top: -0.6875rem;
		border-radius: 1rem;
		background: var(--color-record-ink);
	}
	.vol input::-moz-range-thumb {
		width: 2rem;
		height: 2rem;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-ink);
	}
	@container record (min-width: 900px) {
		.record {
			grid-template: 1fr auto auto auto auto auto 1fr / minmax(0, 1.15fr) minmax(0, 1fr);
			gap: 1.875rem 4rem;
			padding: 1.5rem 4.5rem 1.5rem 2.5rem;
		}
		.disc-cell {
			grid-row: 1 / -1;
		}
		.note {
			grid-column: 2;
			grid-row: 1;
			align-self: end;
		}
		.track {
			grid-column: 2;
			grid-row: 2;
			flex-direction: column-reverse;
			align-items: flex-start;
		}
		.big {
			font-size: min(14cqw, 25cqh);
		}
		.track h2 {
			font-size: 2.375rem;
		}
		.track .aim p {
			font-size: 1.5rem;
		}
		.duo {
			grid-column: 2;
			grid-row: 3;
			font-size: clamp(1.0625rem, 1.55cqw, 1.375rem);
			justify-content: flex-start;
			gap: clamp(1.125rem, 2.7cqw, 2.5rem);
			white-space: nowrap;
		}
		.duo dd {
			font-size: clamp(1.75rem, 2.8cqw, 2.5rem);
		}
		.deck {
			grid-column: 2;
			grid-row: 4;
			justify-content: flex-start;
		}
		.deck button.plus {
			order: 5;
			width: 5.625rem;
		}
		.vol {
			grid-column: 2;
			grid-row: 5;
			font-size: 1.3125rem;
		}
	}
	@container record (max-width: 380px) {
		.deck {
			gap: 0.5rem;
		}
		.deck button {
			width: 3.75rem;
			height: 3.75rem;
		}
		.deck button.main {
			width: 5rem;
			height: 5rem;
		}
	}
	@container record (max-height: 480px) {
		.record {
			grid-template: 1fr auto auto auto auto 1fr / 46% minmax(0, 1fr);
			gap: 0.5rem 1.375rem;
			padding: 0.375rem 1.375rem;
		}
		.disc-cell {
			grid-row: 1 / -1;
		}
		.note {
			grid-column: 2;
			grid-row: 1;
			align-self: end;
			min-height: 0;
		}
		.track,
		.duo,
		.deck {
			grid-column: 2;
		}
		.track {
			grid-row: 2;
		}
		.big {
			font-size: 24cqh;
		}
		.track h2 {
			font-size: 1.3125rem;
		}
		.track .aim p {
			font-size: 0.9375rem;
		}
		.duo {
			grid-row: 3;
			font-size: 1rem;
		}
		.duo dd {
			font-size: 1.3125rem;
		}
		.deck {
			grid-row: 4;
		}
		.deck button {
			width: 3.5rem;
			height: 3.5rem;
		}
		.deck button.main {
			width: 4.5rem;
			height: 4.5rem;
		}
		.vol {
			display: none;
		}
	}
</style>
