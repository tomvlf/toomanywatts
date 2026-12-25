<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The other you: any day of the past year on the orange hill of all-sports fitness, with the
	// month names under it and three days at one tap. Gaps in the data are gaps in the hill. The
	// slider keeps its name, keys and rules. Ported from docs/prototypes/time-machine/tm.js.
	import type { SportId } from '$lib/shared-kernel/sports';
	import { formatDayNumber } from '$lib/shared-kernel/format';
	import type { QuickDays, TimeMachine } from '../../application/queries/time-machine';
	import { fitnessOn } from '../../application/queries/time-machine';
	import Badge from './Badge.svelte';
	import { area } from './road';
	import { keyStep, stepAt } from './slider';
	import { dateText } from './words';

	let {
		data,
		day,
		quick,
		canPick,
		sport,
		onDrag,
		onQuick,
		onRelease
	}: {
		data: TimeMachine;
		day: number;
		quick: QuickDays;
		/** Whether the sport is known on a day a button goes to. */
		canPick: (day: number) => boolean;
		sport: SportId;
		onDrag: (day: number) => void;
		onQuick: (day: number) => void;
		/** The pointer was released: the page may announce the words now. */
		onRelease: () => void;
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
	const height = (at: number) => {
		const fitness = fitnessOn(data, at);
		return fitness === null ? h : h - (fitness / top) * h;
	};
	const x = $derived(Math.min(w - 13, Math.max(13, ((day - data.from) / span) * w)));
	const buttons = $derived([
		{ name: 'Year ago', at: quick.yearAgo },
		{ name: 'Best', at: quick.best },
		{ name: 'Month ago', at: quick.monthAgo }
	]);
	/** The twelve month names under the hill; the shown one is underlined. */
	const months = $derived(
		Array.from({ length: 12 }, (_, m) => {
			const at = data.from + ((m + 0.5) / 12) * span;
			const name = formatDayNumber(Math.round(at), 'dayLong').split(' ')[1] ?? '';
			return { name, on: Math.min(11, Math.floor(((day - data.from) / span) * 12)) === m };
		})
	);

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
		onpointerup={onRelease}
		onpointermove={(event) => event.buttons & 1 && move(event)}
	>
		{#if w > 0}
			<svg viewBox="0 0 {w} {h}" aria-hidden="true">
				<path class="land" d={land} />
				<Badge who="now" {sport} x={w - 12} y={height(data.today)} r={9} />
				<Badge who="then" {sport} x={x} y={height(day)} r={13} />
			</svg>
		{/if}
	</div>
	<p class="months" aria-hidden="true">
		{#each months as { name, on }, m (m)}
			<span class:on>
				<span class="full">{name.slice(0, 3)}</span>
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
	.land {
		fill: var(--time-near);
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
	@container time (min-width: 43.25rem) {
		.when {
			padding: 1.5rem;
		}
		.track {
			height: 120px;
		}
		.months .full {
			display: inline;
		}
		.months .initial {
			display: none;
		}
	}
	@media (max-height: 700px) {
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
