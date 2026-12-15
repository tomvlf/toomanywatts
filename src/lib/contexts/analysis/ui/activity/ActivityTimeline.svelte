<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { Timeline } from '../../application/queries/activity-streams';
	import { CHANNELS, extent, panels, readout } from './timeline-chart';

	/**
	 * The whole activity on one Canvas 2D chart (DESIGN.md rule 1): stacked panels share one
	 * time axis and one crosshair, driven by pointer or keyboard, read out as text below. The
	 * worker capped the series at about one bucket per pixel; gaps stay gaps.
	 */
	let { line }: { line: Timeline } = $props();

	const LEFT = 56;
	const RIGHT = 8;
	const AXIS = 22;
	const GAP = 10;
	const INSET = 4;
	const heightOf = (main: boolean) => (main ? 120 : 64);

	let canvas: HTMLCanvasElement;
	let index = $state<number | null>(null);
	const drawn = $derived(panels(line));
	const height = $derived(drawn.reduce((sum, panel, i) => sum + heightOf(i === 0) + GAP, 0) + AXIS);
	const last = $derived(Math.max(0, line.x.length - 1));
	const text = $derived(index === null ? '' : readout(line, index));

	const tokens = {
		grid: '--color-border',
		ink: '--color-chart-ink',
		cursor: '--color-text',
		lap: '--color-neutral-soft'
	} as const;
	let palette: Record<keyof typeof tokens, string> | undefined;
	let series: Record<string, string> = {};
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
		context.font = '12px system-ui, sans-serif';
		const plotWidth = Math.max(1, width - LEFT - RIGHT);
		const toX = (seconds: number) => LEFT + (seconds / line.duration) * plotWidth;
		const mid = (i: number) => toX(line.x[i] + line.bucketSeconds / 2);

		let top = 0;
		for (const [panelIndex, panel] of drawn.entries()) {
			const panelHeight = heightOf(panelIndex === 0);
			const meta = CHANNELS[panel.channel];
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
			context.fillText(`${max.toFixed(meta.digits)} ${meta.unit}`, 2, top + 12);
			context.fillText(`${min.toFixed(meta.digits)}`, 2, top + panelHeight - 2);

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

	function move(to: number) {
		index = Math.max(0, Math.min(last, to));
	}

	function pointer(event: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const ratio = (event.clientX - rect.left - LEFT) / Math.max(1, rect.width - LEFT - RIGHT);
		move(Math.floor(Math.max(0, Math.min(0.9999, ratio)) * line.x.length));
	}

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
		else if (event.key === 'Escape') index = null;
		else return;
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
		void height;
		draw();
	});
</script>

<section aria-labelledby="timeline-heading">
	<h2 id="timeline-heading">Through the activity</h2>
	<p class="legend" aria-label="Chart lines">
		{#each line.channels as channel (channel)}
			<span>
				<span
					class="chip"
					class:dashed={channel === 'target'}
					style="--chip: var({CHANNELS[channel].token})"
				></span>
				{CHANNELS[channel].label}
			</span>
		{/each}
		{#if line.laps.length}<span><span class="chip lap"></span> Workout steps</span>{/if}
	</p>
	<canvas
		bind:this={canvas}
		style="height: {height}px"
		role="slider"
		tabindex="0"
		aria-label="Activity timeline, {formatClock(line.duration)} long"
		aria-valuemin={0}
		aria-valuemax={last}
		aria-valuenow={index ?? 0}
		aria-valuetext={text || 'Use the arrow keys to read the activity second by second'}
		onpointermove={pointer}
		onpointerdown={pointer}
		onkeydown={keydown}
	></canvas>
	<p class="readout" aria-live="polite">
		{text || 'Point at the chart, or focus it and use the arrow keys (Shift for bigger steps).'}
	</p>
	{#if line.bucketSeconds > 1}
		<p class="note">
			Each point averages {line.bucketSeconds} seconds; gaps are pauses or missing sensor data.
		</p>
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
