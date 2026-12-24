<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/gabarito';
	import { stepRoles } from '../../application/queries/workout-steps';
	import type { RunView } from '../../application/use-cases/RunWorkout';
	import type { RideSession } from '../ride-session.svelte';
	import { countdownCue, workoutKey, type WorkoutAction } from '../workout';
	import { wattSlack, type Reading } from './record';
	import {
		courseView,
		freeView,
		noteOf,
		outsideView,
		paceSlack,
		workoutView,
		type Button,
		type LiveView
	} from './live-view';
	import { courseDisc, unplannedDisc, workoutDisc, type MinuteReading, type RideDisc } from './ride-pieces';
	import RecordDisc from './RecordDisc.svelte';
	import PausePanel from './PausePanel.svelte';
	import Icon from './Icon.svelte';

	/**
	 * The riding screen for every ride: the record with the plan around its rim (or the ridden
	 * minutes on a ride without one, or the track outside), the label against its target ring,
	 * the title and its line, the large figure, the figures row, the buttons beside Pause and
	 * the slider. All texts come from live-view.ts; this component only renders them and
	 * forwards the rider's actions.
	 */
	let {
		session,
		pace,
		onfinish,
		onoptions,
		onmap,
		errorHelp = null
	}: {
		session: RideSession;
		/** Running: pace and spm instead of watts and rpm. */
		pace: boolean;
		/** The rider asked to finish; gets the ridden line for the finish screen. */
		onfinish: (trace: readonly { x: number; value: number | null }[]) => void;
		/** Open the sensors and options sheet. */
		onoptions: () => void;
		/** Open the full map (outside rides). */
		onmap: () => void;
		/**
		 * The next step after a location error, from the route that combines the contexts;
		 * appended to the session's error in the note while riding outside.
		 */
		errorHelp?: ((error: string) => string | null) | null;
	} = $props();

	let snapshot = $derived(session.snapshot);
	let view = $derived(snapshot?.view ?? null);
	let course = $derived(session.courseSnapshot ?? null);
	let shifting = $derived(session.shiftingSnapshot ?? null);
	let steps = $derived(session.steps);
	let roles = $derived(stepRoles(steps));
	let live = $derived(session.live);

	/** What kind of ride is on the record. */
	let kind = $derived<'workout' | 'course' | 'free' | 'outside'>(
		view ? 'workout' : course ? 'course' : session.mode === 'outdoor' ? 'outside' : 'free'
	);

	// The last three recorded seconds' power, for the label's reading; one groove point per
	// recorded second; and the ridden minutes for a ride without a plan. Plain arrays: only
	// `count` and `tick` are reactive, so long rides stay cheap.
	let recent: (number | null)[] = [];
	let points: { x: number; value: number | null }[] = [];
	let minutes: MinuteReading[] = [];
	let current = { index: -1, powerSum: 0, powerN: 0, speedSum: 0, speedN: 0 };
	let count = $state(0);
	let tick = $state(0);
	let lastSeconds = -1;

	/** The unplanned disc's minutes: the completed ones plus the minute being ridden. */
	let riddenMinutes = $derived.by((): MinuteReading[] => {
		void tick;
		const now: MinuteReading = {
			power: current.powerN ? current.powerSum / current.powerN : null,
			speed: current.speedN ? current.speedSum / current.speedN : null
		};
		return current.index >= 0 ? [...minutes, now] : minutes;
	});

	let disc = $derived.by((): RideDisc | null => {
		if (view) {
			return workoutDisc(steps, view.durations, session.ftp, {
				index: view.index,
				inStep: view.inStep
			});
		}
		if (course) return courseDisc(session.coursePoints, course.lengthM, course.distanceM);
		return unplannedDisc(riddenMinutes, session.ftp, live.seconds);
	});

	$effect(() => {
		const reading = live;
		const plate = disc;
		if (!plate || !reading.sample || reading.seconds === lastSeconds) return;
		lastSeconds = reading.seconds;
		const sample = reading.sample;
		recent.push(sample.power);
		if (recent.length > 3) recent.shift();
		tick++;
		// The ridden minutes of a ride without a plan.
		const index = Math.floor(reading.seconds / 60);
		if (index !== current.index) {
			if (current.index >= 0) {
				minutes.push({
					power: current.powerN ? current.powerSum / current.powerN : null,
					speed: current.speedN ? current.speedSum / current.speedN : null
				});
			}
			current = { index, powerSum: 0, powerN: 0, speedSum: 0, speedN: 0 };
		}
		if (sample.power !== null) {
			current.powerSum += sample.power;
			current.powerN++;
		}
		if (sample.speedMps !== null) {
			current.speedSum += sample.speedMps;
			current.speedN++;
		}
		// The engraved line stops at the end of a workout or course; the label keeps reading.
		if ((view && view.done) || (course && course.done)) return;
		const x =
			kind === 'workout'
				? (plate.at ?? reading.seconds)
				: kind === 'course'
					? (course?.distanceM ?? reading.seconds)
					: ((reading.seconds % 3600) + 3600) % 3600;
		points.push({ x, value: pace ? sample.speedMps : sample.power });
		count = points.length;
	});

	/** The label's reading: the mean power of the last three recorded seconds that have one. */
	let power = $derived.by(() => {
		void tick;
		const values = recent.filter((value) => value !== null);
		return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
	});

	/** The grade of the course piece ahead; null at the end, so the line says "then Finish". */
	let nextGrade = $derived.by(() => {
		if (!course) return null;
		const ahead = session.coursePoints.find((point) => point.d > course.distanceM + 50);
		return ahead ? ahead.grade : null;
	});

	let model = $derived.by((): LiveView | null => {
		const sample = live.sample;
		const common = {
			power,
			speedMps: sample?.speedMps ?? null,
			cadence: sample?.cadence ?? null,
			hr: sample?.hr ?? null,
			seconds: live.seconds
		};
		if (view) {
			return workoutView({
				pace,
				view,
				steps,
				roles,
				...common,
				resistance: session.command === 'resistance' ? session.target : null
			});
		}
		if (course) return courseView({ pace, snapshot: course, nextGrade, shifting, ...common });
		if (kind === 'outside') {
			return outsideView({
				pace,
				...common,
				grade: sample?.grade ?? null,
				distanceM: session.totals.distanceM
			});
		}
		return freeView({
			pace,
			shifting,
			command: session.command ?? null,
			target: session.target,
			...common,
			distanceM: session.totals.distanceM
		});
	});

	/** What the label's dial follows; null while there is no reading, so nothing looks on target. */
	let dialReading = $derived.by((): Reading | null => {
		if (view && model?.label.ring) {
			const target = view.target;
			if (target.watts !== null) return power === null ? null : { value: power, target: target.watts };
			if (target.pace !== null) {
				const speed = live.sample?.speedMps;
				return speed ? { value: 1000 / speed, target: target.pace } : null;
			}
			return null;
		}
		if (kind === 'free' && !pace && session.command === 'erg' && session.target !== null) {
			return power === null ? null : { value: power, target: session.target };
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

	/** The ridden track outside, thinned by the recorder; redrawn once per tick. */
	let track = $derived.by(() => {
		void live.fixes;
		if (kind !== 'outside' || !session.active) return null;
		return { path: session.active.path(), position: session.active.where() };
	});

	/** An action the engine refused; gone after the next action. */
	let refused = $state('');

	/** The session's error, with the GPS help appended outside, as the note's first match asks. */
	function rideError(): string {
		if (!session.error || session.mode !== 'outdoor' || !errorHelp) return session.error;
		const help = errorHelp(session.error);
		return help ? `${session.error} ${help}` : session.error;
	}

	let note = $derived(
		noteOf({
			error: rideError(),
			trainer: snapshot?.trainer.error
				? `Trainer: ${snapshot.trainer.error}`
				: course?.trainer.error
					? `Trainer: ${course.trainer.error}`
					: shifting?.trainer.error
						? `Shifting refused: ${shifting.trainer.error}`
						: null,
			refused,
			bailout: snapshot?.bailout.active
				? 'workout'
				: shifting?.bailout.active
					? 'gears'
					: null,
			waitingGps: session.mode === 'outdoor' && live.fixes === 0 && !session.paused,
			autoPaused: live.paused && !session.paused,
			workoutNotice: session.workoutNotice,
			controllerNotice: session.controllerNotice,
			ergOff: !!view && !view.erg && !pace,
			gearsEnd: shifting?.limited
				? shifting.gear === 0
					? 'Lowest gear: there is no easier one.'
					: 'Highest gear: there is no harder one.'
				: null,
			status: session.status
		})
	);

	/** Opt-in countdown beeps, in a workout. */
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

	/** A workout key or button action. */
	function actWorkout(action: WorkoutAction) {
		refused = '';
		if (action === 'pause') {
			void session.pause();
			return;
		}
		const workout = session.workout;
		if (!workout || !view) return;
		// erg() publishes the new snapshot synchronously, so the intended next state is
		// captured here: re-reading view.erg after the call would already show the new value.
		const ergNext = !view.erg;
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
								: workout.erg(ergNext);
		if (!result.ok) refused = result.error;
		else if (action === 'erg') {
			if (ergNext) session.status = '';
			else session.manualResistance();
		}
	}

	/** A deck button: gears shift, a free ride's control steps, the map opens. */
	function actButton(action: Button['action']) {
		refused = '';
		switch (action) {
			case 'pause':
				return void session.pause();
			case 'finish':
				return onfinish(points);
			case 'map':
				return onmap();
			case 'back':
			case 'skip':
			case 'extend':
				return actWorkout(action);
			case 'easier':
			case 'harder': {
				const direction = action === 'harder' ? 1 : -1;
				if (session.shifting) return session.shifting.shift(direction);
				return actWorkout(action);
			}
			case 'less':
			case 'more':
				return session.step(action === 'more' ? 1 : -1);
		}
	}

	let sliderEl = $state<HTMLInputElement | null>(null);

	/** The pause panel covers the screen while paused, and asks when a leave was attempted. */
	let panelOpen = $derived(session.paused || session.confirmDiscard);

	function onkeydown(event: KeyboardEvent) {
		// The pause panel owns the keys while it is open; its buttons are focused.
		if (panelOpen) return;
		if (view) {
			if (view.done) return;
			// Space pauses every ride, even with the slider focused.
			if (event.key === ' ' && event.target === sliderEl) {
				event.preventDefault();
				return void session.pause();
			}
			const action = workoutKey(event);
			if (!action) return;
			event.preventDefault();
			return actWorkout(action);
		}
		// Every other ride: Space pauses, and the session keeps gears, difficulty and target keys.
		const target = event.target as HTMLElement | null;
		if (event.key === ' ' && !target?.closest('input, select, textarea, button')) {
			event.preventDefault();
			void session.pause();
		}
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

	/** The slope-felt slider moves the course's difficulty in tens, on release. */
	function slopeChanged(event: Event) {
		const controller = session.course;
		if (!controller || !course) return;
		const value = Number((event.target as HTMLInputElement).value);
		const steps = Math.round((value - course.difficulty) / 10);
		for (let i = 0; i < Math.abs(steps); i++) {
			const result = steps > 0 ? controller.harder() : controller.easier();
			if (!result.ok) {
				refused = result.error;
				return;
			}
		}
	}

	function sliderChanged(action: string, event: Event) {
		if (action === 'intensity') intensityChanged(event);
		else if (action === 'resistance') resistanceChanged(event);
		else slopeChanged(event);
	}

	/** The slider's fill, as a share of its range. */
	function fill(value: number, min: number, max: number): string {
		return `${((value - min) / (max - min)) * 100}%`;
	}

	/** The icon for a deck button. */
	function iconFor(action: Button['action']): 'back' | 'skip' | 'minus' | 'plus' | 'pin' | 'pause' | 'flag' {
		switch (action) {
			case 'back':
				return 'back';
			case 'skip':
				return 'skip';
			case 'easier':
			case 'less':
				return 'minus';
			case 'harder':
			case 'more':
				return 'plus';
			case 'map':
				return 'pin';
			case 'finish':
				return 'flag';
			default:
				return 'pause';
		}
	}
</script>

<svelte:window {onkeydown} />

{#if model && disc}
	<div class="record" role="region" aria-label="Live ride">
		<div class="disc-cell" inert={panelOpen}>
			<RecordDisc
				{disc}
				road={kind === 'course'}
				ring={model.label.ring}
				reading={dialReading}
				slack={pace ? paceSlack : wattSlack}
				label={{ value: model.label.value, sub: model.label.sub }}
				history={points}
				{count}
				{threshold}
				bias={view?.bias ?? 1}
				track={model.middle === 'map' ? track : null}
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
					<dd>
						{figure.value}{#if figure.unit}<span class="visually-hidden"> {figure.unit}</span>{/if}
					</dd>
				</div>
			{/each}
		</dl>
		<div class="deck" inert={panelOpen}>
			{#each model.buttons as button (button.action)}
				<button
					type="button"
					class="key"
					class:plus={button.action === 'extend'}
					aria-label={button.name}
					aria-keyshortcuts={button.keys || undefined}
					onclick={() => actButton(button.action)}
				>
					{#if button.label}{button.label}{:else}<Icon name={iconFor(button.action)} />{/if}
				</button>
			{/each}
			<button
				type="button"
				class="main"
				aria-label={model.large.name}
				aria-keyshortcuts={model.large.keys || undefined}
				onclick={() => actButton(model.large.action)}
			>
				<Icon name={iconFor(model.large.action)} size={36} />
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
					onchange={(event) => sliderChanged(model.slider?.action ?? '', event)}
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
		flex-wrap: wrap;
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
		/* A value never splits across lines: "--" stays whole, a figure wraps as one. */
		white-space: nowrap;
	}
	/* The unit of a figure, for screen readers only; the row itself shows bare numbers. */
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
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
