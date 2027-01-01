<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { DistributionBin, PowerHrPoint } from '../../application/queries/activity-streams';
	import { binLabel, driftTakeaway } from './distribution';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * Heart rate against power, first half as circles and second half as squares, so the
	 * halves differ by shape as well as color (DESIGN.md rule 6). The table under it holds
	 * the same comparison per power bin and is the readable form of the chart.
	 */
	let {
		points,
		bins
	}: {
		/** The points: power and heart rate at the same moment. */
		points: readonly PowerHrPoint[];
		/** How many seconds one point stands for. */
		pointSeconds: number;
		/** The heart rate at each level of power, for both halves. */
		bins: readonly DistributionBin[];
	} = $props();

	/** The height of the chart, in pixels. */
	const HEIGHT = 260;
	/** The room around the chart, in pixels. */
	const PAD = { left: 44, right: 12, top: 10, bottom: 30 };
	/** The drawing on the page. */
	let canvas = $state<HTMLCanvasElement>();
	/** The names of the colors in the app's style. */
	const tokens = {
		grid: '--color-border',
		ink: '--color-chart-ink',
		early: '--color-series-1',
		late: '--color-series-5'
	} as const;
	/** The colors, read from the page. */
	let palette: Record<keyof typeof tokens, string> | undefined;

	/** The levels of power with a heart rate. */
	const rows = $derived(bins.filter((bin) => bin.hrEarly !== null || bin.hrLate !== null));
	/** A heart rate as text; "--" when unknown. */
	const round = (value: number | null) => (value === null ? '--' : `${Math.round(value)} bpm`);
	/** How much the heart rate changed, as text. */
	const difference = (bin: DistributionBin) =>
		bin.hrEarly === null || bin.hrLate === null
			? '--'
			: `${bin.hrLate >= bin.hrEarly ? '+' : ''}${Math.round(bin.hrLate - bin.hrEarly)} bpm`;

	/** Draws the chart. */
	function draw() {
		if (!canvas || !palette || !points.length) return;
		const width = Math.max(280, canvas.getBoundingClientRect().width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(HEIGHT * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, HEIGHT);
		context.font = `12px ${getComputedStyle(canvas).fontFamily}`;
		let maxPower = 1;
		let minHr = Infinity;
		let maxHr = -Infinity;
		for (const point of points) {
			if (point.power > maxPower) maxPower = point.power;
			if (point.hr < minHr) minHr = point.hr;
			if (point.hr > maxHr) maxHr = point.hr;
		}
		if (maxHr - minHr < 2) {
			minHr -= 1;
			maxHr += 1;
		}
		const plotW = width - PAD.left - PAD.right;
		const plotH = HEIGHT - PAD.top - PAD.bottom;
		/** The place from left to right for a power. */
		const toX = (power: number) => PAD.left + (power / maxPower) * plotW;
		/** The place from top to bottom for a heart rate. */
		const toY = (hr: number) => PAD.top + ((maxHr - hr) / (maxHr - minHr)) * plotH;
		context.strokeStyle = palette.grid;
		context.lineWidth = 1;
		context.strokeRect(PAD.left, PAD.top, plotW, plotH);
		context.fillStyle = palette.ink;
		context.textAlign = 'right';
		context.textBaseline = 'middle';
		context.fillText(`${Math.round(maxHr)}`, PAD.left - 6, PAD.top + 6);
		context.fillText(`${Math.round(minHr)}`, PAD.left - 6, PAD.top + plotH - 6);
		context.textAlign = 'center';
		context.textBaseline = 'top';
		context.fillText('0 W', PAD.left + 12, PAD.top + plotH + 8);
		context.fillText(`${Math.round(maxPower)} W`, PAD.left + plotW - 20, PAD.top + plotH + 8);
		for (const point of points) {
			const x = toX(point.power);
			const y = toY(point.hr);
			context.fillStyle = point.late ? palette.late : palette.early;
			context.beginPath();
			if (point.late) context.rect(x - 3, y - 3, 6, 6);
			else context.arc(x, y, 3.2, 0, Math.PI * 2);
			context.fill();
		}
	}

	onMount(() => {
		palette = cssColors(document.documentElement, tokens);
		draw();
		const stopScheme = onColorSchemeChange(() => {
			palette = cssColors(document.documentElement, tokens);
			draw();
		});
		if (typeof ResizeObserver === 'undefined') return stopScheme;
		const observer = new ResizeObserver(() => draw());
		if (canvas) observer.observe(canvas);
		return () => {
			observer.disconnect();
			stopScheme();
		};
	});
	$effect(() => {
		void points;
		draw();
	});
</script>

<section aria-labelledby="power-hr-heading">
	<h2 id="power-hr-heading">{m.heart_rate_against_power}</h2>
	{#if points.length}
		<p>{driftTakeaway(bins)}</p>
		<p class="legend" role="group" aria-label={m.chart_marks}>
			<span><span class="mark early"></span> {m.first_half}</span>
			<span><span class="mark late"></span> {m.second_half}</span>
		</p>
		<figure>
			<canvas bind:this={canvas} style="height: {HEIGHT}px" aria-hidden="true"></canvas>
			<figcaption class="sr-only">
				{m.power_hr_caption}
			</figcaption>
		</figure>
		<div class="table-wrap">
			<table>
				<caption class="sr-only">{m.mean_hr_per_power_bin}</caption>
				<thead>
					<tr>
						<th scope="col">{m.stat_power}</th>
						<th scope="col">{m.first_half}</th>
						<th scope="col">{m.second_half}</th>
						<th scope="col">{m.change_noun}</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as bin (bin.from)}
						<tr>
							<th scope="row">{binLabel(bin)}</th>
							<td>{round(bin.hrEarly)}</td>
							<td>{round(bin.hrLate)}</td>
							<td>{difference(bin)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<p>--</p>
	{/if}
</section>

<style>
	figure {
		margin: 0;
	}
	canvas {
		display: block;
		inline-size: 100%;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		align-items: center;
	}
	.legend > span {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.mark {
		display: inline-block;
		inline-size: 0.7rem;
		block-size: 0.7rem;
	}
	.mark.early {
		border-radius: 50%;
		background: var(--color-series-1);
	}
	.mark.late {
		background: var(--color-series-5);
	}
	.table-wrap {
		overflow-x: auto;
	}
	table {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.35rem 0.6rem;
		text-align: right;
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
	}
	thead th:first-child,
	tbody th {
		text-align: left;
		font-weight: 500;
	}
	p {
		max-width: 62ch;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
