<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { Timeline } from '../../application/queries/activity-streams';
	import { channelOf, CHANNELS, extent, panels, readout } from './timeline-chart';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * The whole activity on one Canvas 2D chart (DESIGN.md rule 1): stacked panels share one
	 * time axis and one crosshair, driven by pointer or keyboard, read out as text below. The
	 * worker capped the series at about one bucket per pixel; gaps stay gaps. Dragging, or
	 * Enter at two points, selects a span the page summarizes.
	 */
	let {
		line,
		onselect,
		strokes = false
	}: {
		/** The measurements over time. */
		line: Timeline;
		/** Whether the cadence counts strokes, as in rowing. */
		strokes?: boolean;
		/** A selected span in session-clock seconds; null when cleared. */
		onselect?: (range: { from: number; to: number } | null) => void;
	} = $props();

	/** Room on the left for the numbers, in pixels. */
	const LEFT = 56;
	/** Room on the right, in pixels. */
	const RIGHT = 8;
	/** Room under the chart for the times, in pixels. */
	const AXIS = 22;
	/** Space between two panels, in pixels. */
	const GAP = 10;
	/** Space inside a panel, in pixels. */
	const INSET = 4;
	/** The height of a panel; the first one is taller. */
	const heightOf = (main: boolean) => (main ? 120 : 64);

	/** The drawing on the page. */
	let canvas: HTMLCanvasElement;
	/** The point being read; null when none is. */
	let index = $state<number | null>(null);
	/** Where a selection started (bucket), while the second end is being chosen. */
	let anchor = $state<number | null>(null);
	/** The chosen part, as point numbers; null when none is. */
	let selection = $state<{ from: number; to: number } | null>(null);
	/** The panels, one for each measurement. */
	const drawn = $derived(panels(line));
	/** The height of the whole chart, in pixels. */
	const height = $derived(drawn.reduce((sum, panel, i) => sum + heightOf(i === 0) + GAP, 0) + AXIS);
	/** The number of the last point. */
	const last = $derived(Math.max(0, line.x.length - 1));
	/** The values at the point being read, in words. */
	const text = $derived(index === null ? '' : readout(line, index, strokes));

	/** The names of the colors in the app's style. */
	const tokens = {
		grid: '--color-border',
		ink: '--color-chart-ink',
		cursor: '--color-text',
		lap: '--color-neutral-soft',
		selected: '--color-action-soft',
		mark: '--color-action-strong'
	} as const;
	/** The colors, read from the page. */
	let palette: Record<keyof typeof tokens, string> | undefined;
	/** The color of each line. */
	let series: Record<string, string> = {};
	/** Reads the colors again, for example after a change to dark. */
	function readPalette() {
		const root = document.documentElement;
		palette = cssColors(root, tokens);
		series = cssColors(
			root,
			Object.fromEntries(
				Object.entries(CHANNELS).map(([key, meta]) => [key, meta.token])
			) as Record<string, `--${string}`>
		);
	}

	/** Draws the whole chart. */
	function draw() {
		if (!canvas || !palette || !line.x.length) return;
		const width = Math.max(280, canvas.getBoundingClientRect().width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, height);
		context.font = `12px ${getComputedStyle(canvas).fontFamily}`;
		const plotWidth = Math.max(1, width - LEFT - RIGHT);
		/** Turns a moment into a place from left to right. */
		const toX = (seconds: number) => LEFT + (seconds / line.duration) * plotWidth;
		/** The middle of a point, from left to right. */
		const mid = (i: number) => toX(line.x[i] + line.bucketSeconds / 2);

		const plotBottom = height - AXIS - GAP;
		if (selection) {
			context.fillStyle = palette.selected;
			const from = toX(line.x[selection.from]);
			const to = toX(Math.min(line.duration, line.x[selection.to] + line.bucketSeconds));
			context.fillRect(from, 0, Math.max(2, to - from), plotBottom);
		}
		if (anchor !== null) {
			context.strokeStyle = palette.mark;
			context.lineWidth = 2;
			context.beginPath();
			context.moveTo(mid(anchor), 0);
			context.lineTo(mid(anchor), plotBottom);
			context.stroke();
		}

		let top = 0;
		for (const [panelIndex, panel] of drawn.entries()) {
			const panelHeight = heightOf(panelIndex === 0);
			const meta = channelOf(panel.channel, strokes);
			const values = line.series[panel.channel];
			const both = panel.overlay ? [...values, ...line.series[panel.overlay]] : values;
			const { min, max } = extent(both, meta.fromZero);
			// Inset so a line at the extremes does not sit on the frame.
			const toY = (value: number) =>
				top + INSET + ((max - value) / (max - min)) * (panelHeight - 2 * INSET);

			// Workout laps as alternating bands behind the first panel.
			if (panelIndex === 0)
				for (const [lapIndex, lap] of line.laps.entries())
					if (lapIndex % 2 === 0) {
						context.fillStyle = palette.lap;
						context.fillRect(toX(lap.from), top, toX(lap.to) - toX(lap.from), panelHeight);
					}

			context.strokeStyle = palette.grid;
			context.lineWidth = 1;
			context.beginPath();
			context.moveTo(LEFT, top + panelHeight);
			context.lineTo(LEFT + plotWidth, top + panelHeight);
			context.moveTo(LEFT, top);
			context.lineTo(LEFT + plotWidth, top);
			context.stroke();
			context.fillStyle = palette.ink;
			context.fillText(`${formatNumber(max, meta.digits, true)} ${meta.unit}`, 2, top + 12);
			context.fillText(formatNumber(min, meta.digits, true), 2, top + panelHeight - 2);

			/** Draws one line; it stops where a value is missing. */
			const stroke = (data: readonly (number | null)[], color: string, dashed: boolean) => {
				context.beginPath();
				let drawing = false;
				for (let i = 0; i < data.length; i++) {
					const value = data[i];
					if (value === null) {
						drawing = false;
						continue;
					}
					if (drawing) context.lineTo(mid(i), toY(value));
					else context.moveTo(mid(i), toY(value));
					drawing = true;
				}
				context.strokeStyle = color;
				context.lineWidth = dashed ? 1.5 : 1.25;
				context.setLineDash(dashed ? [5, 4] : []);
				context.stroke();
				context.setLineDash([]);
			};
			stroke(values, series[panel.channel], false);
			if (panel.overlay) stroke(line.series[panel.overlay], series[panel.overlay], true);
			top += panelHeight + GAP;
		}

		// Time axis: about six labels on the session clock.
		context.fillStyle = palette.ink;
		const step = Math.max(60, Math.ceil(line.duration / 6 / 60) * 60);
		for (let seconds = 0; seconds <= line.duration; seconds += step) {
			const x = toX(seconds);
			const label = formatClock(seconds);
			context.fillText(
				label,
				Math.min(x, width - context.measureText(label).width - 2),
				height - 6
			);
		}

		if (index !== null) {
			const x = mid(index);
			context.strokeStyle = palette.cursor;
			context.lineWidth = 1;
			context.beginPath();
			context.moveTo(x, 0);
			context.lineTo(x, height - AXIS);
			context.stroke();
		}
	}

	/** Moves the reading line to a point. */
	function move(to: number) {
		index = Math.max(0, Math.min(last, to));
		if (anchor !== null && dragging)
			selection = { from: Math.min(anchor, index), to: Math.max(anchor, index) };
	}

	/** Report the selection in seconds; a single bucket is not a span. */
	function commit() {
		if (selection && selection.to > selection.from)
			onselect?.({
				from: line.x[selection.from],
				to: Math.min(line.duration, line.x[selection.to] + line.bucketSeconds)
			});
		else selection = null;
		anchor = null;
	}

	/** Forgets the chosen part. */
	function clear() {
		selection = null;
		anchor = null;
		onselect?.(null);
	}

	/** True while the mouse or finger is held down. */
	let dragging = $state(false);
	/** The point under the mouse or finger. */
	const at = (event: PointerEvent) => {
		const rect = canvas.getBoundingClientRect();
		const ratio = (event.clientX - rect.left - LEFT) / Math.max(1, rect.width - LEFT - RIGHT);
		return Math.floor(Math.max(0, Math.min(0.9999, ratio)) * line.x.length);
	};
	/** Begins choosing a part. */
	function pointerdown(event: PointerEvent) {
		if (event.button !== 0) return;
		dragging = true;
		canvas.setPointerCapture?.(event.pointerId);
		selection = null;
		anchor = at(event);
		move(anchor);
	}
	/** Ends choosing a part. */
	function pointerup() {
		if (!dragging) return;
		dragging = false;
		commit();
	}

	/** Lets the keyboard read the chart and choose a part. */
	function keydown(event: KeyboardEvent) {
		const at = index ?? 0;
		const big = Math.max(1, Math.round(line.x.length / 20));
		if (event.key === 'ArrowLeft' || event.key === 'ArrowDown')
			move(at - (event.shiftKey ? big : 1));
		else if (event.key === 'ArrowRight' || event.key === 'ArrowUp')
			move(at + (event.shiftKey ? big : 1));
		else if (event.key === 'PageDown') move(at - big);
		else if (event.key === 'PageUp') move(at + big);
		else if (event.key === 'Home') move(0);
		else if (event.key === 'End') move(last);
		else if (event.key === 'Enter' || event.key === ' ') {
			if (anchor === null) {
				selection = null;
				anchor = at;
				index = at;
			} else {
				selection = { from: Math.min(anchor, at), to: Math.max(anchor, at) };
				commit();
			}
		} else if (event.key === 'Escape') {
			index = null;
			clear();
		} else return;
		event.preventDefault();
	}

	onMount(() => {
		readPalette();
		draw();
		const stopScheme = onColorSchemeChange(() => {
			readPalette();
			draw();
		});
		if (typeof ResizeObserver === 'undefined') return stopScheme;
		const observer = new ResizeObserver(() => draw());
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			stopScheme();
		};
	});
	$effect(() => {
		void line;
		void index;
		void selection;
		void anchor;
		void height;
		draw();
	});
</script>

<section aria-labelledby="timeline-heading">
	<h2 id="timeline-heading">{m.through_the_activity}</h2>
	<p class="legend" role="group" aria-label={m.chart_lines}>
		{#each line.channels as channel (channel)}
			<span>
				<span
					class={['chip', { dashed: channel === 'target' }]}
					style="--chip: var({CHANNELS[channel].token})"
				></span>
				{channelOf(channel, strokes).label}
			</span>
		{/each}
		{#if line.laps.length}<span><span class="chip lap"></span> {m.workout_steps}</span>{/if}
	</p>
	<canvas
		bind:this={canvas}
		style="height: {height}px"
		role="slider"
		tabindex="0"
		aria-label={m.activity_timeline(formatClock(line.duration))}
		aria-valuemin={0}
		aria-valuemax={last}
		aria-valuenow={index ?? 0}
		aria-valuetext={text || m.arrow_keys_hint}
		onpointermove={(event) => move(at(event))}
		onpointerdown={pointerdown}
		onpointerup={pointerup}
		onpointercancel={pointerup}
		onkeydown={keydown}
	></canvas>
	<p class="readout" aria-live="polite">
		{text || '\u00a0'}
	</p>
	{#if anchor !== null && !dragging}
		<p class="note" aria-live="polite">
			{m.anchor_from(formatClock(line.x[anchor]))}
		</p>
	{/if}
	{#if selection}
		<button type="button" class="clear" onclick={clear}>{m.clear}</button>
	{/if}
</section>

<style>
	section {
		margin: 1.5rem 0;
	}
	canvas {
		display: block;
		width: 100%;
		touch-action: pan-y;
	}
	canvas:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.readout {
		min-height: 2.6em;
		margin: 0.4rem 0 0;
		font-variant-numeric: tabular-nums;
	}
	.note {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
		color: var(--color-chart-ink);
	}
	.clear {
		min-height: 44px;
		margin-top: 0.25rem;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 0.9rem;
		font-size: 0.875rem;
		margin: 0 0 0.5rem;
	}
	.chip {
		display: inline-block;
		width: 0.9em;
		height: 0.25em;
		vertical-align: middle;
		margin-right: 0.25em;
		background: var(--chip);
	}
	.chip.dashed {
		background: repeating-linear-gradient(90deg, var(--chip) 0 4px, transparent 4px 7px);
	}
	.chip.lap {
		height: 0.9em;
		background: var(--color-neutral-soft);
		border: 1px solid var(--color-border-strong);
	}
</style>
