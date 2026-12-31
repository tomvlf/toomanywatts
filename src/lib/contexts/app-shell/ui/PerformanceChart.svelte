<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A simple line chart, drawn as one picture because that is far lighter for a phone than thousands
of separate elements.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { extent } from '$lib/shared-kernel/arrays';
	import ChartTable from './ChartTable.svelte';
	import type { ChartColumns } from './chart-table';
	import { messages } from './messages';

	/** Column zero is elapsed seconds or Unix seconds; remaining columns are bounded series. */
	let {
		data,
		labels,
		time = false,
		table
	}: { data: ChartColumns; labels: readonly string[]; time?: boolean; table?: string } = $props();
	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** The surface that is drawn on. */
	let canvas: HTMLCanvasElement;
	/** The height in pixels. */
	const height = 220;
	/** The colours the chart needs, by their name in the stylesheet. */
	const tokens = {
		grid: '--color-border',
		ink: '--color-chart-ink',
		s1: '--color-series-1',
		s2: '--color-series-2',
		s3: '--color-series-3'
	} as const;
	/** Resolved on first draw and on scheme change, not on every redraw. */
	let palette: Record<keyof typeof tokens, string> | undefined;

	/**
	 * Draw the whole chart again: the grid, then each line. A missing value leaves a gap in the line.
	 */
	function draw() {
		if (!canvas) return;
		const c = (palette ??= cssColors(document.documentElement, tokens));
		const colors = [c.s1, c.s2, c.s3];
		const rect = canvas.getBoundingClientRect();
		const width = Math.max(280, rect.width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, height);
		const left = 48;
		const right = 14;
		const top = 12;
		const bottom = 38;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, height - top - bottom);
		const xs = data[0] ? Array.from(data[0]) : [];
		const finiteXs = xs.filter((value): value is number => typeof value === 'number');
		const [minX, maxX] = extent(finiteXs) ?? [0, 1];
		const xSpan = Math.max(1, maxX - minX);
		const series = data.slice(1);
		const measured = series.flatMap((column) =>
			Array.from(column).filter(
				(value): value is number => typeof value === 'number' && Number.isFinite(value)
			)
		);
		const [minY, maxY] = extent(measured) ?? [0, 1];
		const ySpan = Math.max(1, maxY - minY);
		/** The place from left to right for a value. */
		const x = (value: number) => left + ((value - minX) / xSpan) * plotWidth;
		/** The place from top to bottom for a value. */
		const y = (value: number) => top + ((maxY - value) / ySpan) * plotHeight;

		context.strokeStyle = c.grid;
		context.fillStyle = c.ink;
		context.font = `12px ${getComputedStyle(canvas).fontFamily}`;
		context.lineWidth = 1;
		for (let row = 0; row <= 4; row++) {
			const yy = top + (row / 4) * plotHeight;
			context.beginPath();
			context.moveTo(left, yy);
			context.lineTo(left + plotWidth, yy);
			context.stroke();
		}
		for (let column = 0; column <= 6; column++) {
			const xx = left + (column / 6) * plotWidth;
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.stroke();
		}

		for (const [seriesIndex, column] of series.entries()) {
			context.beginPath();
			let started = false;
			for (let i = 0; i < xs.length; i++) {
				const xxValue = xs[i];
				const yyValue = column[i];
				if (typeof xxValue !== 'number' || typeof yyValue !== 'number') {
					started = false;
					continue;
				}
				const xx = x(xxValue);
				const yy = y(yyValue);
				if (!started) context.moveTo(xx, yy);
				else context.lineTo(xx, yy);
				started = true;
			}
			context.strokeStyle = colors[seriesIndex % colors.length];
			context.lineWidth = 2;
			context.stroke();
		}
	}

	onMount(() => {
		draw();
		const stopScheme = onColorSchemeChange(() => {
			palette = undefined;
			draw();
		});
		if (typeof ResizeObserver === 'undefined') return stopScheme;
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			stopScheme();
		};
	});
	$effect(() => {
		void data;
		draw();
	});
</script>

<canvas bind:this={canvas} class="chart" aria-label={table ?? m.performance_chart_label}></canvas>
{#if table}<ChartTable {data} {labels} {time} caption={table} />{/if}

<style>
	.chart {
		display: block;
		min-width: 0;
		width: 100%;
		height: 220px;
		margin-block: 1rem;
	}
</style>
