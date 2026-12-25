<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The other you: any day of the past year on the line of fitness, and three days at one tap.
	import type { QuickDays, TimeMachine } from '../../application/queries/time-machine';
	import { fitnessOn } from '../../application/queries/time-machine';
	import { area } from './road';
	import { keyStep, stepAt } from './slider';
	import { dateText } from './words';

	let {
		data,
		day,
		quick,
		canPick,
		onDrag,
		onQuick
	}: {
		data: TimeMachine;
		day: number;
		quick: QuickDays;
		/** Whether the sport is known on a day a button goes to. */
		canPick: (day: number) => boolean;
		onDrag: (day: number) => void;
		onQuick: (day: number) => void;
	} = $props();

	let w = $state(0);
	let h = $state(0);
	const span = $derived(data.today - data.from);
	/** Yesterday is the last day to compare with. */
	const last = $derived(span - 1);
	const values = $derived(
		Array.from({ length: span + 1 }, (_, i) => fitnessOn(data, data.from + i))
	);
	const top = $derived(Math.max(1, ...values.map((value) => value ?? 0)) * 1.1);
	const land = $derived(w > 0 ? area(values, w, h, top) : '');
	const height = (at: number) => h - ((fitnessOn(data, at) ?? 0) / top) * h;
	const x = $derived(Math.min(w - 11, Math.max(11, ((day - data.from) / span) * w)));
	const buttons = $derived([
		{ name: 'Year ago', at: quick.yearAgo },
		{ name: 'Best', at: quick.best },
		{ name: 'Month ago', at: quick.monthAgo }
	]);

	function move(event: PointerEvent & { currentTarget: HTMLElement }) {
		const box = event.currentTarget.getBoundingClientRect();
		// The picture runs to today, one day past the slider's end.
		onDrag(data.from + Math.min(last, stepAt(event.clientX - box.left, box.width, span)));
	}
	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		move(event);
	}
	function keydown(event: KeyboardEvent) {
		const step = keyStep(event.key, day - data.from, last);
		if (step === null) return;
		event.preventDefault();
		onDrag(data.from + step);
	}
</script>

<section class="when" aria-label="The other you">
	<div
		class="track"
		role="slider"
		tabindex="0"
		aria-label="Compare with"
		aria-valuemin={0}
		aria-valuemax={last}
		aria-valuenow={day - data.from}
		aria-valuetext={dateText(day, true)}
		bind:clientWidth={w}
		bind:clientHeight={h}
		onkeydown={keydown}
		onpointerdown={pointerdown}
		onpointermove={(event) => event.buttons & 1 && move(event)}
	>
		{#if w > 0}
			<svg viewBox="0 0 {w} {h}" aria-hidden="true">
				<path class="land" d={land} />
				<circle class="today" cx={w - 9} cy={height(data.today)} r="7" />
				<line x1={x} x2={x} y1="0" y2={h} />
				<circle class="then" cx={x} cy={height(day)} r="11" />
			</svg>
		{/if}
	</div>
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
		height: 46px;
		cursor: ew-resize;
		touch-action: pan-y;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.land {
		fill: color-mix(in srgb, var(--color-text) 17%, var(--color-bg));
	}
	line {
		stroke: var(--color-text);
		stroke-width: 3;
	}
	.today,
	.then {
		fill: var(--time-now);
		stroke: var(--time-then-ink);
		stroke-width: 3;
	}
	.then {
		fill: var(--time-then);
		stroke-width: 3.5;
	}
	.quick {
		display: flex;
		gap: 0.4rem;
		margin-top: 0.6rem;
	}
	.quick button {
		flex: 1;
		min-height: 44px;
		padding: 0;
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
	@media (max-height: 700px) {
		.when {
			padding-block: 0.4rem 0.5rem;
		}
		.quick {
			margin-top: 0.4rem;
		}
	}
	@container time (min-width: 43.25rem) {
		.when {
			padding: 2rem 1.5rem;
		}
		.track {
			height: 150px;
		}
	}
	/* A phone on its side: everything beside the picture has to fit under one thumb. */
	@media (max-height: 480px) {
		.when {
			padding-block: 0.75rem;
		}
		.track {
			height: 46px;
		}
	}
</style>
