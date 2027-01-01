<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Power, or Pace for a run: what the athlete holds for a chosen time, today and on the other
	// day. Two lines, time across and output up, over the land TIME.power draws from their points.
	// Sliding sideways chooses the time; both values stand on their own line, and the gap between
	// them is the page's big number. The axis, the dots and the time marks stay the page's own.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { observeHeight } from '$lib/ui/height';
	import { TIME, type TimeBox } from '$lib/ui/art/time.js';
	import type { WATERTIME } from '$lib/ui/art/water-time.js';
	import { waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { n } from '$lib/ui/poster/shapes';
	import { formatSpan } from '$lib/shared-kernel/units';
	import { outputAt, type Side } from '../../application/queries/time-machine';
	import { labelAt, linePoints, powerScale, stopNear, type Unit } from './power';
	import { keyStep } from './slider';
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
		/** Called when another duration is chosen. */
		onStop: (stop: number) => void;
		/** The pointer was released: the page may announce the words now. */
		onRelease: () => void;
	} = $props();

	/** The picture's box; the drawing covers it from under the words down. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height below the words, in pixels. */
	let h = $state(0);
	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});
	/** How much larger everything is on a wide screen. */
	const u = $derived(w > 700 ? 1.7 : 1);
	/** The same for text and dots, which grow less. */
	const small = $derived(Math.min(u, 1.3));
	/** The height of the whole picture, in pixels. */
	const artH = $derived(low + h);
	/** Both curves; the other day's is null when the sport was not known yet. */
	const curves = $derived([now.curve, then.curve]);
	/** Where time and output go in the picture; null when today has no curve. */
	const scale = $derived(
		w > 0 && h > 0 && now.curve ? powerScale(curves, unit, w, artH, low, u) : null
	);
	/** The chosen duration, in seconds. */
	const seconds = $derived(stops[stop]!);
	/** The place of the chosen duration, from the left. */
	const x = $derived(scale ? scale.x(seconds) : 0);
	/** Today's output for that time. */
	const nowOutput = $derived(outputAt(now, seconds)?.output ?? null);
	/** The other day's output for that time. */
	const thenOutput = $derived(outputAt(then, seconds)?.output ?? null);
	/** The radius of the dots on the lines. */
	const dot = $derived(7 * small);

	/** The width of each label, measured on the page. */
	let widths = $state({ now: 0, then: 0, time: 0 });
	/** The height of a label. */
	const labelH = $derived(32 * small);
	/** Both labels: the higher value over the lines, the lower one under them. */
	const labels = $derived.by(() => {
		if (!scale) return [];
		const nowOver = nowOutput === null || thenOutput === null || nowOutput >= thenOutput;
		return [
			{ who: 'then' as const, name: other, output: thenOutput, over: !nowOver },
			{ who: 'now' as const, name: m.today, output: nowOutput, over: nowOver }
		].flatMap(({ who, name, output, over }) => {
			if (output === null) return [];
			const at = labelAt(
				over ? 'over' : 'under',
				x,
				{ width: widths[who], height: labelH },
				{ width: w, dot },
				curves,
				scale
			);
			return [{ who, name, text: outputText(output, unit, paceMetres), y: scale.y(output), ...at }];
		});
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

	/** The words on the picture, as boxes the drawing's clouds stay away from. */
	let words = $state.raw<readonly TimeBox[]>([]);
	$effect(() => {
		// Re-measure when the pins move or grow, and when the picture changes size.
		void labels;
		void timeLeft;
		void widths;
		void w;
		void h;
		void low;
		if (!root || !w || !h) return;
		const base = root.getBoundingClientRect();
		words = [
			// The page's own words stand on the sky above the picture.
			{ x: 0, y: 0, w, h: low },
			...[...root.querySelectorAll('.pin')].map((el) => {
				const box = el.getBoundingClientRect();
				return {
					x: box.left - base.left,
					y: box.top - base.top + low,
					w: box.width,
					h: box.height
				};
			})
		];
	});

	/** The water drawing, loaded only for a sport on the water. */
	let waterArt = $state<typeof WATERTIME | null>(null);
	const water = $derived(waterSport(sport) ? sport : null);
	$effect(() => {
		let active = true;
		waterArt = null;
		if (water)
			void waterDrawing(water, 'time').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});
	/** The land under the lines; null until the scale and the words are known. */
	const art = $derived.by(() => {
		if (!scale || !now.curve || !then.curve) return null;
		const room = {
			w,
			h: artH,
			now: linePoints(now.curve, scale),
			then: then.curve ? linePoints(then.curve, scale) : [],
			foot: scale.foot,
			words,
			run: unit === 'pace'
		};
		if (waterSport(sport)) return waterArt?.power(sport, room) ?? null;
		return TIME.power(room);
	});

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
	{#if scale && now.curve}
		{#if art}
			<Drawing {art} box={[0, 0, w, artH]} class="land" />
		{/if}
		<svg class="scene" viewBox="0 0 {w} {artH}" aria-hidden="true">
			<!-- The chosen time's axis, the dots on the lines and the marks stay the page's own. -->
			<path
				d="M{n(x)} {n(Math.min(...labels.map(({ y }) => y), scale.foot))}V{n(scale.foot)}"
				stroke="var(--time-ink)"
				stroke-width="2"
			/>
			{#each labels as { who, y } (who)}
				<circle
					cx={n(x)}
					cy={n(y)}
					r={dot}
					fill="var(--{who === 'now' ? 'poster-paper' : 'time-ink'})"
					stroke="var(--{who === 'now' ? 'time-ink' : 'poster-paper'})"
					stroke-width={2.5 * small}
				/>
			{/each}
			{#each marks as { mark, at } (mark)}
				<text
					x={n(at)}
					y={n((scale.foot + artH) / 2)}
					fill="var(--time-road)"
					text-anchor="middle"
					dominant-baseline="central"
					font-size={n(14 * small)}
					font-weight="600"
				>
					{formatSpan(mark)}
				</text>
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
				bind:clientWidth={widths[who]}
				style:left="{n(left)}px"
				style:top="{n(top)}px"
				style:line-height="{labelH}px"
				style:font-size="{small}rem"
			>
				{name} <b>{text}</b>
			</span>
		{/each}
		<span
			class="pin time"
			aria-hidden="true"
			bind:clientWidth={widths.time}
			style:left="{n(timeLeft)}px"
			style:top="{n((scale.foot + artH) / 2 - 14 * small)}px"
			style:line-height="{28 * small}px"
			style:font-size="{small}rem"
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
	.power > :global(.land),
	.scene {
		position: absolute;
		inset: 0;
		width: 100%;
		height: auto;
		bottom: auto;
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
		outline: 3px solid var(--time-ink);
		outline-offset: -4px;
	}
	.pin {
		position: absolute;
		padding: 0 0.75em;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--time-ink);
		font-weight: 500;
		white-space: nowrap;
		pointer-events: none;
	}
	.pin b {
		font-weight: 750;
	}
	.pin.then {
		background: var(--time-ink);
		color: var(--poster-paper);
	}
	@container time (max-height: 43rem) and (max-width: 999px) {
		.power {
			min-height: 220px;
		}
	}
</style>
