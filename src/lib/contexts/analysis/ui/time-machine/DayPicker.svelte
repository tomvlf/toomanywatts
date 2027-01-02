<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The other you: any day of the past year on the orange hill of all-sports fitness, with the
	// month names under it and three days at one tap. Gaps in the data are gaps in the hill. The
	// slider keeps its name, keys and rules. Ported from docs/prototypes/time-machine/tm.js.
	import type { QuickDays, TimeMachine } from '../../application/queries/time-machine';
	import { fitnessOn } from '../../application/queries/time-machine';
	import { area } from './road';
	import { keyStep, stepAt } from './slider';
	import { dateText, monthNames } from './words';
	import { messages } from '../messages';

	/** The picker's words. */
	const m = messages();

	let {
		data,
		day,
		quick,
		canPick,
		onDrag,
		onQuick,
		onRelease
	}: {
		/** The fitness of each day. */
		data: TimeMachine;
		/** The chosen day. */
		day: number;
		/** The days with their own button. */
		quick: QuickDays;
		/** Whether the sport is known on a day a button goes to. */
		canPick: (day: number) => boolean;
		/** Called while the finger slides to a day. */
		onDrag: (day: number) => void;
		/** Called when a button is tapped. */
		onQuick: (day: number) => void;
		/** The pointer was released: the page may announce the words now. */
		onRelease: () => void;
	} = $props();

	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** How many days the hill covers. */
	const span = $derived(data.today - data.from);
	/** Yesterday is the last day to compare with. */
	const last = $derived(span - 1);
	/** The fitness of each day; null for a gap. */
	const values = $derived(
		Array.from({ length: span + 1 }, (_, i) => fitnessOn(data, data.from + i))
	);
	/** The top of the drawing, a little above the best day. */
	const top = $derived(Math.max(1, ...values.map((value) => value ?? 0)) * 1.1);
	/** The shape of the hill. */
	const land = $derived(w > 0 ? area(values, w, h, top) : '');
	/** The line along its top. */
	const ridge = $derived(w > 0 ? area(values, w, h, top, true) : '');
	/** How high the hill is on a day. */
	const height = (at: number) => {
		const fitness = fitnessOn(data, at);
		return fitness === null ? h : h - (fitness / top) * h;
	};
	/** Where the chosen day is, from the left. */
	const x = $derived(Math.min(w - 9, Math.max(9, ((day - data.from) / span) * w)));
	/** The buttons with their days. */
	const buttons = $derived([
		{ name: m.year_ago, at: quick.yearAgo },
		{ name: m.best, at: quick.best },
		{ name: m.month_ago, at: quick.monthAgo }
	]);
	/** Up to twelve month names under the hill, each once; the shown one is underlined. */
	const months = $derived(
		monthNames(data.from, span).map(({ name, short }, m, all) => ({
			// Twelve names touch each other with the full stop that French adds.
			short: short.replace(/\.$/, ''),
			name,
			on: Math.min(all.length - 1, Math.floor(((day - data.from) / span) * all.length)) === m
		}))
	);

	/** Goes to the day under the finger. */
	function move(event: PointerEvent & { currentTarget: HTMLElement }) {
		const box = event.currentTarget.getBoundingClientRect();
		// The picture runs to today, one day past the slider's end.
		onDrag(data.from + Math.min(last, stepAt(event.clientX - box.left, box.width, span)));
	}
	/** Begins sliding. */
	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		move(event);
	}
	/** Lets the keyboard choose a day. */
	function keydown(event: KeyboardEvent) {
		const step = keyStep(event.key, day - data.from, last);
		if (step === null) return;
		event.preventDefault();
		onDrag(data.from + step);
	}
</script>

<section class="when" aria-label={m.the_other_you}>
	<div
		class="track"
		role="slider"
		tabindex="0"
		aria-label={m.compare_with}
		aria-valuemin={0}
		aria-valuemax={last}
		aria-valuenow={day - data.from}
		aria-valuetext={dateText(day, true)}
		bind:clientWidth={w}
		bind:clientHeight={h}
		onkeydown={keydown}
		onpointerdown={pointerdown}
		onpointerup={onRelease}
		onpointermove={(event) => event.buttons & 1 && move(event)}
	>
		{#if w > 0}
			<svg viewBox="0 0 {w} {h}" aria-hidden="true">
				<defs>
					<linearGradient id="time-hill" x1="0" y1="0" x2="0" y2="1">
						<stop class="high" offset="0" />
						<stop class="foot" offset="1" />
					</linearGradient>
				</defs>
				<path d={land} fill="url(#time-hill)" />
				<path class="ridge" d={ridge} />
				<circle class="now" cx={w - 9} cy={height(data.today)} r="7" />
				<circle class="then" cx={x} cy={height(day)} r="8" />
			</svg>
		{/if}
	</div>
	<p class="months" aria-hidden="true">
		{#each months as { name, short, on }, m (m)}
			<span class={{ on }}>
				<span class="full">{short}</span>
				<span class="initial">{name[0]}</span>
			</span>
		{/each}
	</p>
	<div class="quick">
		{#each buttons as { name, at } (name)}
			<button
				type="button"
				disabled={at === null || !canPick(at)}
				aria-pressed={at === day}
				onclick={() => at !== null && onQuick(at)}
			>
				{name}
			</button>
		{/each}
	</div>
</section>

<style>
	.when {
		padding: 0.6rem var(--pad) 0.75rem;
	}
	.track {
		height: 54px;
		cursor: ew-resize;
		touch-action: pan-y;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.ridge {
		fill: none;
		stroke: var(--time-line);
		stroke-width: 2.6;
		stroke-linejoin: round;
	}
	.high {
		stop-color: var(--time-high);
	}
	.foot {
		stop-color: var(--time-foot);
	}
	circle {
		fill: var(--color-text);
		stroke: var(--color-surface);
		stroke-width: 2.5;
	}
	.now {
		fill: var(--color-surface);
		stroke: var(--color-text);
		stroke-width: 3;
	}
	.months {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
		font-weight: 500;
		text-align: center;
	}
	.months .on {
		font-weight: 750;
		text-decoration: underline;
		text-decoration-thickness: 3px;
		text-underline-offset: 4px;
	}
	.months .full {
		display: none;
	}
	.quick {
		display: flex;
		gap: 0.4rem;
		/* The words may use the room the badges on the hill need beside them. */
		margin: 0.6rem -0.85rem 0;
	}
	.quick button {
		/* As wide as its words first, then a share of the rest: no language spills over the edge. */
		flex: 1 1 auto;
		min-height: 44px;
		padding: 0 0.3rem;
		font-size: min(1rem, 4.2cqw);
		border: 0;
		border-radius: 99px;
		background: var(--color-surface);
		color: var(--color-text);
		font-weight: 600;
		white-space: nowrap;
	}
	.quick [aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.quick :disabled {
		opacity: 0.45;
		cursor: default;
	}
	@container time (min-width: 43.25rem) {
		.when {
			padding: 1.5rem 0.9rem;
		}
		.track {
			height: 120px;
		}
	}
	/* Only a panel at its full width has room for twelve names; a size smaller keeps them apart. */
	@container time (min-width: 57rem) {
		.months {
			font-size: 0.75rem;
		}
		.months .full {
			display: inline;
		}
		.months .initial {
			display: none;
		}
	}
	@container time (max-height: 44rem) {
		.when {
			padding-block: 0.4rem 0.5rem;
		}
		.track {
			height: 36px;
		}
		.quick {
			margin-top: 0.4rem;
		}
	}
</style>
