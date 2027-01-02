<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The screen during a ride. It looks like a record on a turntable: one turn is the whole ride, and
the needle shows where the athlete is.
-->
<script lang="ts">
	import { stepRoles } from '../../application/queries/workout-steps';
	import type { RunView } from '../../application/use-cases/RunWorkout';
	import type { RideSession } from '../ride-session.svelte';
	import { messages } from '../messages';
	import { countdownCue, workoutKey, type WorkoutAction } from '../workout';
	import { wattSlack, type Reading } from './record';
	import {
		courseView,
		freeView,
		gearsEndOf,
		noteOf,
		outsideView,
		paceSlack,
		trainerRefusalOf,
		workoutView,
		type Button,
		type LiveView
	} from './live-view';
	import {
		courseDisc,
		unplannedDisc,
		workoutDisc,
		type MinuteReading,
		type RiddenRecord,
		type RideDisc
	} from './ride-pieces';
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
		rowing = false,
		onfinish,
		onoptions,
		onmap,
		errorHelp = null
	}: {
		/** The running ride. */
		session: RideSession;
		/** Running: pace and spm instead of watts and rpm. */
		pace: boolean;
		/** Rowing: a split and strokes beside the watts. */
		rowing?: boolean;
		/** The rider asked to finish; gets the ridden record for the finish screen. */
		onfinish: (ridden: RiddenRecord) => void;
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

	/** The active language's words; the layout re-mounts this screen on a switch. */
	const m = messages();
	/** The state of the workout; missing without one. */
	let snapshot = $derived(session.snapshot);
	/** The current step; null without a workout. */
	let view = $derived(snapshot?.view ?? null);
	/** The state of the road; null without one. */
	let course = $derived(session.courseSnapshot ?? null);
	/** The state of the virtual gears; null without them. */
	let shifting = $derived(session.shiftingSnapshot ?? null);
	/** The steps of the workout. */
	let steps = $derived(session.steps);
	/** What each step is: an interval, a rest and so on. */
	let roles = $derived(stepRoles(steps));
	/** The newest readings. */
	let live = $derived(session.live);

	/** What kind of ride is on the record. */
	let kind = $derived<'workout' | 'course' | 'free' | 'outside'>(
		view ? 'workout' : course ? 'course' : session.mode === 'outdoor' ? 'outside' : 'free'
	);

	// The last three recorded seconds' power, for the label's reading; one groove point per
	// recorded second; and the ridden minutes for a ride without a plan. Plain arrays: only
	// `count` and `tick` are reactive, so long rides stay cheap.
	let recent: (number | null)[] = [];
	/** The line that is cut into the record: one point for each second. */
	let points: { x: number; value: number | null }[] = [];
	/** The finished minutes of a ride without a plan. */
	let minutes: MinuteReading[] = [];
	/** The sums of the minute that is being ridden. */
	let current = { index: -1, powerSum: 0, powerN: 0, speedSum: 0, speedN: 0 };
	/** How many points the line has. */
	let count = $state(0);
	/** Goes up with every new second, so the screen knows it must look again. */
	let tick = $state(0);
	/** The last second that was used, so none counts twice. */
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

	/** The record to draw. */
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
		// While the ride is paused nothing is measured, so the last watts must not linger.
		if (reading.paused && recent.length) {
			recent = [];
			tick++;
		}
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
		// The engraved line belongs to a workout's prescription, and stops at its end; the label
		// keeps reading.
		if (!view || view.done) return;
		const x = plate.at ?? reading.seconds;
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

	/** All texts and buttons for this moment. */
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
				rowing,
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
				rowing,
				...common,
				grade: sample?.grade ?? null,
				distanceM: session.totals.distanceM
			});
		}
		return freeView({
			pace,
			rowing,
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
			if (target.watts !== null)
				return power === null ? null : { value: power, target: target.watts };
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

	/** The one message on screen; null when there is nothing to say. */
	let note = $derived(
		noteOf({
			error: rideError(),
			trainer: trainerRefusalOf(snapshot, course, shifting),
			refused,
			bailout: snapshot?.bailout.active ? 'workout' : shifting?.bailout.active ? 'gears' : null,
			waitingGps: session.mode === 'outdoor' && live.fixes === 0 && !session.paused,
			autoPaused: live.paused && !session.paused,
			workoutNotice: session.workoutNotice,
			controllerNotice: session.controllerNotice,
			ergOff: !!view && !view.erg && !pace && !rowing,
			gearsEnd: gearsEndOf(shifting),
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
	/** Sound a short or long beep. */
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
		// The app never sets a rowing machine, so there is no ERG to switch.
		if (!workout || !view || (rowing && action === 'erg')) return;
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

	/** Hand the ridden line and its record, at rest, to the finish screen. */
	function finish() {
		onfinish({ kind, trace: points, disc: disc && { ...disc, at: null } });
	}

	/** A deck button: gears shift, a free ride's control steps, the map opens. */
	function actButton(action: Button['action']) {
		refused = '';
		switch (action) {
			case 'pause':
				return void session.pause();
			case 'finish':
				return finish();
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

	/** The slider. */
	let sliderEl = $state<HTMLInputElement | null>(null);

	/** The pause panel covers the screen while paused, and asks when a leave was attempted. */
	let panelOpen = $derived(session.paused || session.confirmDiscard);

	/** What the keys do during a ride. */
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

	/** Where the rider's finger holds the slider; null when it follows the ride. */
	let held = $state<number | null>(null);
	/** When the slider last sent something, in milliseconds. */
	let sentAt = 0;

	/** While the slider moves the trainer follows, at most four times a second. */
	function sliderMoved(event: Event) {
		held = Number((event.target as HTMLInputElement).value);
		if (model?.slider?.action !== 'intensity' || performance.now() - sentAt < 250) return;
		sentAt = performance.now();
		sendIntensity(held);
	}

	/** The finger leaves the slider: send the chosen value. */
	function sliderReleased(event: Event) {
		const value = Number((event.target as HTMLInputElement).value);
		held = null;
		if (model?.slider?.action === 'intensity') sendIntensity(value);
		else if (model?.slider?.action === 'resistance') resistanceChanged(event);
		else slopeChanged(event);
	}

	/** Intensity goes out as one change against the workout's current bias. */
	function sendIntensity(value: number) {
		const workout = session.workout;
		if (!workout || !view || value === view.bias) return;
		const result = workout.bias(value - view.bias);
		refused = result.ok ? '' : result.error;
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

	/** The slider's fill, as a share of its range. */
	function fill(value: number, min: number, max: number): string {
		return `${((value - min) / (max - min)) * 100}%`;
	}

	/** Where a button stands: left or right of the large one, or past the right one. */
	function placeOf(action: Button['action']): 'left' | 'right' | 'plus' {
		if (action === 'extend') return 'plus';
		return action === 'back' || action === 'easier' || action === 'less' ? 'left' : 'right';
	}

	/** The icon for a deck button. */
	function iconFor(
		action: Button['action']
	): 'back' | 'skip' | 'minus' | 'plus' | 'pin' | 'pause' | 'flag' {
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
	<div class="record" role="region" aria-label={m.live_ride}>
		<div class="ride" inert={panelOpen}>
			<div class="disc">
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
					bias={view ? view.bias / 100 : 1}
					track={model.middle === 'map' ? track : null}
				/>
			</div>
			<!-- Always there, so a message is announced; without one it takes no room. -->
			<p class={['note', { silent: !note }]} role={note?.alert ? 'alert' : 'status'}>
				{note?.text ?? ''}
			</p>
			<div class="track">
				<div class="what">
					<h2>{model.title}</h2>
					<p class={{ off: model.subStrong }}>{model.sub}</p>
				</div>
				<p class="big">
					{model.big.value}{#if model.big.unit}<small>{model.big.unit}</small>{/if}
				</p>
			</div>
			<dl class={['duo', { four: model.figures.length > 3 }]}>
				{#each model.figures as figure (figure.label)}
					<div>
						<dt>{figure.label}</dt>
						<dd>
							{figure.value}{#if figure.unit}<span class="unit">{` ${figure.unit}`}</span>{/if}
						</dd>
					</div>
				{/each}
			</dl>
			<div class="deck">
				{#each model.buttons as button (button.action)}
					<button
						type="button"
						class={{
							left: placeOf(button.action) === 'left',
							right: placeOf(button.action) === 'right',
							plus: placeOf(button.action) === 'plus'
						}}
						aria-label={button.name}
						aria-keyshortcuts={button.keys || undefined}
						onclick={() => actButton(button.action)}
					>
						{#if button.label}{button.label}{:else}<Icon
								name={iconFor(button.action)}
								size={30}
							/>{/if}
					</button>
				{/each}
				<button
					type="button"
					class="main"
					aria-label={model.large.name}
					aria-keyshortcuts={model.large.keys || undefined}
					onclick={() => actButton(model.large.action)}
				>
					<Icon name={iconFor(model.large.action)} size={44} />
				</button>
			</div>
			{#if model.slider}
				{const shown = $derived(held ?? model.slider.value)}
				<div class="vol">
					<label for="record-slider">{model.slider.label}</label>
					<input
						id="record-slider"
						bind:this={sliderEl}
						type="range"
						min={model.slider.min}
						max={model.slider.max}
						step={model.slider.step}
						value={shown ?? model.slider.min}
						style:--at={fill(shown ?? model.slider.min, model.slider.min, model.slider.max)}
						oninput={sliderMoved}
						onchange={sliderReleased}
					/>
					<output for="record-slider">{shown === null ? '--' : `${shown}%`}</output>
				</div>
			{/if}
		</div>
		{#if panelOpen}
			<PausePanel {session} onfinish={finish} {onoptions} />
		{/if}
	</div>
{/if}

<style>
	/* The sizes are the prototype's (docs/prototypes/ride/p07-record.js), px / 16. */
	.record {
		container: record / size;
		position: relative;
		overflow: hidden;
		background: var(--color-record-bg);
		color: var(--color-record-ink);
		font-variant-numeric: tabular-nums;
		line-height: 1.5;
		user-select: none;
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
	.ride {
		box-sizing: border-box;
		height: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		grid-auto-rows: auto;
		gap: 0.875rem;
		padding: 0.5rem 1.375rem calc(1.125rem + env(safe-area-inset-bottom));
	}
	h2,
	p,
	dl,
	dd {
		margin: 0;
		max-width: none;
		letter-spacing: normal;
	}
	.disc {
		position: relative;
		min-width: 0;
		min-height: 0;
	}
	.note {
		font-size: 1rem;
		line-height: 1.25;
		color: var(--color-record-muted);
		text-align: center;
	}
	.note.silent {
		position: absolute;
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
		font-size: 1.6875rem;
		line-height: 1.1;
		font-weight: 650;
	}
	.what p {
		font-size: 1.3125rem;
		line-height: 1.4375rem;
		color: var(--color-record-muted);
	}
	.what .off {
		color: var(--color-record-mark);
		font-weight: 700;
	}
	.big {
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
		font-size: 1.125rem;
		color: var(--color-record-muted);
	}
	/* Four figures do not fit beside each other: two rows of two. */
	.duo.four {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0 1rem;
		white-space: nowrap;
	}
	.duo.four div:nth-child(even) {
		justify-content: flex-end;
	}
	.duo div {
		display: flex;
		align-items: baseline;
		gap: 0.375rem;
	}
	.duo dd {
		color: var(--color-record-mark);
		font-size: 1.5rem;
		font-weight: 650;
	}
	.unit {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.deck {
		display: grid;
		grid-template-columns: 1fr auto auto auto 1fr;
		align-items: center;
		justify-items: center;
		gap: 0.875rem;
	}
	.deck button {
		width: 4.25rem;
		height: 4.25rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		cursor: pointer;
		touch-action: manipulation;
	}
	.deck button:active {
		background: var(--color-record-key-down);
	}
	/* Back, Pause, Skip, +1 min; or gears, or Map: Pause stays in the middle, whatever stands beside it. */
	.deck .left {
		grid-area: 1 / 2;
	}
	.deck .main {
		grid-area: 1 / 3;
		width: 5.75rem;
		height: 5.75rem;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
	}
	.deck .right {
		grid-area: 1 / 4;
	}
	.deck .plus {
		grid-area: 1 / 5;
		width: 3.75rem;
		height: 3rem;
		border-radius: 1.875rem;
		font-size: 1.0625rem;
		font-weight: 650;
		white-space: nowrap;
		background: none;
	}
	.deck .plus:active {
		background: var(--color-record-key);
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
		padding: 0;
		border: 0;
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
		.ride {
			grid-template: 1fr auto auto auto auto 1fr / minmax(0, 1.15fr) minmax(0, 1fr);
			gap: 1.875rem 4rem;
			padding: 1.5rem 4.5rem 1.5rem 2.5rem;
		}
		.disc {
			grid-row: 1 / -1;
		}
		.note {
			grid-area: 1 / 2;
			align-self: end;
			font-size: 1.3125rem;
			text-align: left;
		}
		.track {
			grid-area: 2 / 2;
			flex-direction: column-reverse;
			align-items: flex-start;
		}
		.big {
			font-size: min(14cqw, 25cqh);
		}
		.track h2 {
			font-size: 2.375rem;
		}
		.what p {
			font-size: 2rem;
			line-height: 2.375rem;
		}
		.duo {
			grid-area: 3 / 2;
			font-size: clamp(1.0625rem, 1.55cqw, 1.375rem);
			justify-content: flex-start;
			gap: clamp(1.125rem, 2.7cqw, 2.5rem);
			white-space: nowrap;
		}
		.duo.four {
			grid-template-columns: auto auto;
			justify-content: start;
			gap: 0.25rem clamp(1.125rem, 2.7cqw, 2.5rem);
		}
		.duo.four div:nth-child(even) {
			justify-content: flex-start;
		}
		.duo dd {
			font-size: clamp(1.75rem, 2.8cqw, 2.5rem);
		}
		.deck {
			grid-area: 4 / 2;
			display: flex;
		}
		.deck .left {
			order: -1;
		}
		.deck .right {
			order: 1;
		}
		.deck .plus {
			order: 2;
			width: 5.625rem;
		}
		.vol {
			grid-area: 5 / 2;
			font-size: 1.3125rem;
		}
	}
	/* A narrow phone: the word above its figure, so three pairs fit in every language. */
	@container record (max-width: 430px) {
		.duo {
			font-size: 1rem;
			line-height: 1.2;
			white-space: nowrap;
		}
		.duo:not(.four) div {
			flex-direction: column;
			gap: 0.1rem;
		}
		.duo:not(.four) div:not(:first-child):not(:last-child) {
			align-items: center;
		}
		.duo:not(.four) div:last-child:not(:first-child) {
			align-items: flex-end;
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
		.deck .main {
			width: 5rem;
			height: 5rem;
		}
		.deck .plus {
			width: 3.75rem;
			height: 3rem;
		}
	}
	@container record (max-height: 480px) {
		.ride {
			grid-template: 1fr auto auto auto 1fr / 46% minmax(0, 1fr);
			gap: 0.5rem 1.375rem;
			padding: 0.375rem 1.375rem;
		}
		.disc {
			grid-row: 1 / -1;
		}
		.note {
			grid-area: 1 / 2;
			align-self: end;
			font-size: 1rem;
			text-align: left;
		}
		.track {
			grid-area: 2 / 2;
		}
		.big {
			font-size: 24cqh;
		}
		.track h2 {
			font-size: 1.3125rem;
		}
		.what p {
			font-size: 1.125rem;
			line-height: 1.25rem;
		}
		.duo {
			grid-area: 3 / 2;
			font-size: 1rem;
		}
		.duo dd {
			font-size: 1.3125rem;
		}
		.deck {
			grid-area: 4 / 2;
		}
		.deck .left,
		.deck .right {
			width: 3.5rem;
			height: 3.5rem;
		}
		.deck .main {
			width: 4.5rem;
			height: 4.5rem;
		}
		.vol {
			display: none;
		}
	}
</style>
