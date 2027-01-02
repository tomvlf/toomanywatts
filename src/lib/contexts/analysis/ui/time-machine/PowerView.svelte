<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Power, or Pace for a run: what the athlete holds for a chosen time, today and on the other
	// day. Today's line is a hill, time across and output up, and you stand on it; what you gained
	// lies as a strip on top. Sliding sideways chooses the time. Both values stand beside their own
	// dot, and the gap between them is the page's big number.
	import type { Person } from '$lib/ui/art/figure-files';
	import { observeHeight } from '$lib/ui/height';
	import { TIME } from '$lib/ui/art/time.js';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { n } from '$lib/ui/poster/shapes';
	import { formatSpan } from '$lib/shared-kernel/units';
	import { outputAt, type Side } from '../../application/queries/time-machine';
	import { labelsAt, lineHeights, powerScale, stopNear, type Unit } from './power';
	import { sharpness, type Draw, type Shelf } from './shelf';
	import { keyStep } from './slider';
	import TimeCanvas from './TimeCanvas.svelte';
	import { outputText } from './words';
	import { messages } from '../messages';

	/** The view's words. */
	const m = messages();

	let {
		low,
		sport,
		unit,
		paceMetres,
		now,
		then,
		stops,
		stop,
		other,
		who,
		shelf,
		onStop,
		onRelease
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The chosen sport. */
		sport: SportId;
		/** Whether the sport is measured by power or by pace. */
		unit: Unit;
		/** The distance a displayed pace describes, in metres. */
		paceMetres: number;
		/** What the athlete can do today. */
		now: Side;
		/** What the athlete could do on the other day. */
		then: Side;
		/** The durations to choose from, in seconds. */
		stops: readonly number[];
		/** The number of the chosen duration. */
		stop: number;
		/** The other day in words: "A year ago" or "4 February". */
		other: string;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The landscapes and pictures of the page. */
		shelf: Shelf;
		/** Called when another duration is chosen. */
		onStop: (stop: number) => void;
		/** The pointer was released: the page may announce the words now. */
		onRelease: () => void;
	} = $props();

	/** The picture's box below the words; the land also lies behind them. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height below the words, in pixels. */
	let h = $state(0);
	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});
	/** The size of the whole picture; null until it is known. */
	const box = $derived(
		w && h && low ? { sport, w, h: Math.round(low + h), low: Math.round(low) } : null
	);
	/** The room for the hill and for the row with the times. */
	const room = $derived(box && TIME.room(box));
	/** Where time and output go in the picture; null when today has no curve. */
	const scale = $derived(room && now.curve ? powerScale(now.curve, unit, w, room) : null);
	/** The measured picture with today's hill; without a curve the land is flat and nobody is on it. */
	const stage = $derived(
		box && room
			? TIME.power({
					...box,
					q: sharpness(),
					heights:
						scale && now.curve
							? lineHeights(now.curve, scale, w, TIME.STEP)
							: Array<number>(Math.ceil(w / TIME.STEP) + 2).fill(room.bottom)
				})
			: null
	);
	/** The heights of the other day's line; null when the sport was not known yet. */
	const before = $derived(
		scale && then.curve ? lineHeights(then.curve, scale, w, TIME.STEP) : null
	);
	/** The chosen duration, in seconds. */
	const seconds = $derived(stops[stop]!);
	/** The place of the chosen duration, from the left. */
	const x = $derived(scale ? scale.x(seconds) : 0);
	/** Today's output for that time. */
	const nowOutput = $derived(outputAt(now, seconds)?.output ?? null);
	/** The other day's output for that time. */
	const thenOutput = $derived(outputAt(then, seconds)?.output ?? null);
	/** Paints the hill with you on it. */
	const draw = $derived.by((): Draw => {
		const [land, old, at, known] = [stage, before, x, !!scale];
		return (ctx, { layers, still }) =>
			land &&
			TIME.paintPower(ctx, land, {
				layers,
				picture: known ? still(TIME.onHill(land, at).figure) : null,
				then: old,
				x: at
			});
	});

	/** How much larger the dots and the times are on a wide screen. */
	const small = $derived(w > 700 ? 1.2 : 1);
	/** The size of each label, measured on the page. */
	let widths = $state({ now: 0, then: 0, time: 0 });
	/** The height of the labels, measured on the page. */
	let labelH = $state(0);
	/** The dots on both lines; the other day's is drawn first. */
	const dots = $derived.by(() => {
		if (!stage) return [];
		return [
			{ who: 'then' as const, line: before, output: thenOutput },
			{ who: 'now' as const, line: stage.scene.now, output: nowOutput }
		].flatMap(({ who, line, output }) =>
			line && output !== null ? [{ who, y: TIME.line(line)(x), output }] : []
		);
	});
	/** Both labels: today's above you, the other one under the dots. */
	const labels = $derived.by(() => {
		if (!stage || !room) return [];
		const places = labelsAt(
			TIME.onHill(stage, x),
			Math.max(...dots.map(({ y }) => y)),
			{ width: w, low, foot: room.foot - 16 * small },
			{ width: widths.now, height: labelH },
			{ width: widths.then, height: labelH }
		);
		return dots.map(({ who, output }) => ({
			who,
			name: who === 'now' ? m.today : other,
			text: outputText(output, unit, paceMetres),
			...places[who]
		}));
	});
	/** The left edge of the chosen time on the axis, which stays inside the picture. */
	const timeLeft = $derived(Math.max(6, Math.min(w - 6 - widths.time, x - widths.time / 2)));
	/** The time marks on the axis, without those that the chosen time covers. */
	const marks = $derived(
		scale
			? [5, 60, 300, 1200, 3600, 14_400]
					.filter((mark) => mark >= scale.from)
					.map((mark) => ({ mark, at: scale.x(mark) }))
					.filter(
						({ at }) => Math.abs(at - timeLeft - widths.time / 2) > widths.time / 2 + 22 * small
					)
			: []
	);

	/** The picture in one sentence, for people who hear the page. */
	const spoken = $derived(
		m.power_spoken(
			formatSpan(seconds),
			outputText(nowOutput, unit, paceMetres),
			other,
			outputText(thenOutput, unit, paceMetres)
		)
	);

	/** Goes to the duration under the finger. */
	function move(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (!scale) return;
		const { left } = event.currentTarget.getBoundingClientRect();
		const next = stopNear(stops, scale.secondsAt(event.clientX - left));
		if (next !== stop) onStop(next);
	}
	/** Begins sliding. A finger may still turn out to scroll the page, so it waits for a move. */
	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		if (event.pointerType !== 'touch') move(event);
	}
	/** Ends sliding; a tap chooses the duration under it. */
	function pointerup(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		move(event);
		onRelease();
	}
	/** Lets the keyboard choose a duration. */
	function keydown(event: KeyboardEvent) {
		const next = keyStep(event.key, stop, stops.length - 1);
		if (next === null) return;
		event.preventDefault();
		onStop(next);
	}
</script>

<div class="power" bind:this={root} bind:clientWidth={w}>
	{#if stage}
		<TimeCanvas
			scene={stage.scene}
			poses={[TIME.onHill(stage, x).figure]}
			{who}
			{shelf}
			height={low + h}
			{draw}
		/>
	{/if}
	{#if stage && scale && room}
		<svg
			class="scene"
			viewBox="0 0 {w} {stage.scene.h}"
			style:height="{low + h}px"
			aria-hidden="true"
		>
			{#if dots.length}
				<path
					class="down"
					d="M{n(x)} {n(Math.max(...dots.map(({ y }) => y)) + 4)}V{n(room.foot - 14 * small)}"
				/>
			{/if}
			{#each dots as { who, y } (who)}
				<circle class="dot {who}" cx={n(x)} cy={n(y)} r={5.4 * small} />
			{/each}
			{#each marks as { mark, at } (mark)}
				<text x={n(at)} y={n(room.foot)} font-size={n(14 * small)}>{formatSpan(mark)}</text>
			{/each}
		</svg>
		<div
			class="grip"
			role="slider"
			tabindex="0"
			aria-label={m.stat_duration}
			aria-valuemin={0}
			aria-valuemax={stops.length - 1}
			aria-valuenow={stop}
			aria-valuetext={spoken}
			style:top="{low}px"
			onkeydown={keydown}
			onpointerdown={pointerdown}
			onpointerup={pointerup}
			onpointermove={(event) => event.buttons & 1 && move(event)}
		></div>
		{#each labels as { who, name, text, left, top } (who)}
			<span
				class="pin {who}"
				aria-hidden="true"
				bind:offsetWidth={widths[who]}
				bind:offsetHeight={labelH}
				style:left="{n(left)}px"
				style:top="{n(top)}px"
			>
				{name} <b>{text}</b>
			</span>
		{/each}
		<span
			class="pin time"
			aria-hidden="true"
			bind:offsetWidth={widths.time}
			style:left="{n(timeLeft)}px"
			style:top="{n(room.foot)}px"
		>
			<b>‹ {formatSpan(seconds)} ›</b>
		</span>
	{/if}
</div>

<style>
	.power {
		position: static;
		flex: 1;
		min-height: 260px;
	}
	.scene {
		position: absolute;
		inset: 0 0 auto;
		width: 100%;
	}
	.scene text {
		fill: var(--poster-paper);
		font-weight: 600;
		text-anchor: middle;
		dominant-baseline: central;
	}
	.down {
		stroke: var(--poster-paper);
		stroke-width: 1.6;
		stroke-dasharray: 3 5;
	}
	.dot {
		fill: var(--poster-paper);
		stroke: var(--time-dusk);
		stroke-width: 2.4;
	}
	.dot.then {
		fill: var(--time-dusk);
		stroke: var(--poster-paper);
	}
	.grip {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		cursor: ew-resize;
		/* Sideways chooses the time, up and down still scrolls the page. */
		touch-action: pan-y;
		user-select: none;
	}
	.grip:focus-visible {
		outline: 3px solid var(--poster-paper);
		outline-offset: -4px;
	}
	.pin.time {
		translate: 0 -50%;
	}
	@container time (max-height: 44rem) and (max-width: 999px) {
		.power {
			min-height: 220px;
		}
	}
</style>
