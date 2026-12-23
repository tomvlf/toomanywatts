<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { CHART_COLORS, drawChart, ruler, scale, type Lane, type Pad } from './sheet-chart';
	import type { Pickable, SheetFocus } from './sheet-focus.svelte';
	import { bucketAt, type SheetSeries } from './sheet-series';

	/**
	 * One channel along the activity. Hover or slide to read a moment; drag with a mouse or
	 * press Enter at two places to select a span; click a named part to select it. The canvas
	 * redraws only when its data, size or selection changes; the cursor is a layer above it.
	 */
	let {
		series,
		lane,
		height,
		pad = { l: 0, r: 0, t: 8, b: 24 },
		axis = true,
		picks,
		focus,
		label,
		valueText,
		zoneOf = null
	}: {
		series: SheetSeries;
		lane: Lane;
		height: number;
		pad?: Pad;
		axis?: boolean;
		/** Named parts a click selects. */
		picks: readonly Pickable[];
		focus: SheetFocus;
		label: string;
		/** The readout in words, for the slider's value. */
		valueText: string;
		zoneOf?: ((value: number) => number) | null;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let look = $state(0);

	const rule = $derived(ruler(series, width, pad));
	const heights = $derived(scale(series, lane, height, pad));
	const cursor = $derived.by(() => {
		if (focus.cursor === null || !width) return null;
		const value = series[lane.channel][bucketAt(series, focus.cursor)];
		return { x: rule.x(focus.cursor), y: value === null ? null : heights.y(value) };
	});

	$effect(() => {
		const restyle = () => look++;
		void document.fonts?.ready.then(restyle);
		return onColorSchemeChange(restyle);
	});

	$effect(() => {
		void look;
		if (!canvas || !width || height <= 0) return;
		const density = Math.min(2, devicePixelRatio || 1);
		canvas.width = Math.round(width * density);
		canvas.height = Math.round(height * density);
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(density, 0, 0, density, 0, 0);
		drawChart(ctx, {
			series,
			lane,
			width,
			height,
			pad,
			axis,
			range: focus.range,
			colors: cssColors(canvas, CHART_COLORS),
			font: getComputedStyle(canvas).fontFamily,
			zoneOf
		});
	});

	let down: { x: number; at: number; dragged: boolean; mouse: boolean } | null = null;
	const xOf = (event: PointerEvent) => event.clientX - canvas!.getBoundingClientRect().left;

	function press(event: PointerEvent) {
		const x = xOf(event);
		down = { x, at: rule.second(x), dragged: false, mouse: event.pointerType === 'mouse' };
		if (!down.mouse) focus.point(down.at);
	}
	function move(event: PointerEvent) {
		const x = xOf(event);
		const at = rule.second(x);
		if (!down?.mouse || (!down.dragged && Math.abs(x - down.x) <= 5)) return focus.point(at);
		if (!down.dragged) canvas!.setPointerCapture(event.pointerId);
		down.dragged = true;
		focus.point(null);
		focus.select(down.at, at + 1);
	}
	function release(event: PointerEvent) {
		if (down?.mouse && !down.dragged && event.type === 'pointerup') {
			const at = down.at;
			const hit = picks.find(({ span }) => span && at >= span.from && at < span.to);
			if (hit) focus.toggle(hit);
			else focus.clear();
		}
		if (down && !down.mouse) focus.point(null);
		down = null;
	}
	/** Where the arrow keys continue after the cursor let go. */
	let seat = 0;
	function key(event: KeyboardEvent) {
		const now = focus.cursor ?? seat;
		const by = series.step * (event.shiftKey ? 10 : 1);
		const moves: Record<string, number> = {
			ArrowRight: now + by,
			ArrowUp: now + by,
			ArrowLeft: now - by,
			ArrowDown: now - by,
			PageUp: now + series.step * 10,
			PageDown: now - series.step * 10,
			Home: 0,
			End: series.duration
		};
		if (event.key in moves) focus.point(moves[event.key]);
		else if (event.key === 'Enter' || event.key === ' ') focus.markHere();
		else return;
		seat = focus.cursor ?? now;
		event.preventDefault();
	}
</script>

<div class="chart" bind:clientWidth={width} style:height={`${height}px`}>
	<canvas
		bind:this={canvas}
		tabindex="0"
		role="slider"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={Math.round(series.duration)}
		aria-valuenow={Math.round(focus.cursor ?? 0)}
		aria-valuetext={valueText}
		onpointerdown={press}
		onpointermove={move}
		onpointerup={release}
		onpointercancel={release}
		onpointerleave={() => {
			if (!down) focus.point(null);
		}}
		onblur={() => focus.point(null)}
		onkeydown={key}
	></canvas>
	{#if cursor}
		<i class="line" style:transform={`translateX(${cursor.x}px)`} style:height={`${heights.foot}px`}
		></i>
		{#if cursor.y !== null}
			<i
				class="dot {lane.kind === 'zones' ? 'ink' : lane.channel}"
				style:transform={`translate(${cursor.x}px, ${cursor.y}px)`}
			></i>
		{/if}
	{/if}
</div>

<style>
	.chart {
		position: relative;
		overflow: hidden;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		cursor: crosshair;
		touch-action: pan-y;
	}
	canvas:focus-visible {
		outline-offset: -3px;
	}
	.line,
	.dot {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none;
	}
	.line {
		width: 1px;
		background: var(--color-sheet-ink);
	}
	.dot {
		box-sizing: border-box;
		left: -5px;
		top: -5px;
		width: 10px;
		height: 10px;
		border: 1.5px solid var(--color-sheet-surface);
		border-radius: 50%;
		background: var(--color-sheet-ink);
	}
	.dot.power {
		background: var(--color-sheet-power);
	}
	.dot.hr {
		background: var(--color-sheet-hr);
	}
	.dot.speed {
		background: var(--color-sheet-speed);
	}
	.dot.elevation {
		background: var(--color-sheet-elevation);
	}
</style>
