<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import type { ActualSeries, ChartVisibility } from './viz/chart-config';
	import { cursorHover } from './viz/chart-config';
	import {
		axisRange,
		targetSeries
	} from './viz/profile-chart';
	import { keyboardTime } from './viz/profile-table';
	import { segmentFill, softPhaseOpacity } from './viz/palette';

	/**
	 * Dependency-free stepped target profile. It redraws from at most 1,800 capped
	 * points, overlays actual readings on the same timeline and exposes one keyboard
	 * slider readout; no chart library intercepts or extends outside its host.
	 * Without an actual overlay it draws reference-style interval bars with 2–4 px
	 * white gaps and rounded 6 px upper corners.
	 */
	let {
		profile,
		actual = null,
		visibility,
		label,
		height = 260
	}: {
		profile: WorkoutProfileDto;
		actual?: ActualSeries | null;
		visibility: ChartVisibility;
		label: string;
		height?: number;
	} = $props();

	let canvas: HTMLCanvasElement;
	let cadenceCanvas = $state<HTMLCanvasElement>();
	let hover = $state('');
	let cursorT = $state<number | null>(null);

	function hoverText(t: number | null): string {
		return cursorHover(profile, t);
	}

	const tokens = {
		surface: '--color-surface',
		ink: '--color-chart-ink',
		target: '--color-target-line',
		actual: '--color-actual-line',
		cursor: '--color-text',
		highlight: '--color-highlight',
		highlightSoft: '--color-highlight-soft'
	} as const;
	/** Resolved on first draw and on scheme change, never per hover or live sample. */
	let palette: Record<keyof typeof tokens, string> | undefined;
	const colors = () => (palette ??= cssColors(document.documentElement, tokens));

	function draw() {
		if (!canvas) return;
		const c = colors();
		const rect = canvas.getBoundingClientRect();
		const width = Math.max(280, rect.width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, height);
		const left = 56;
		const right = 14;
		const top = 12;
		const bottom = 38;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, height - top - bottom);
		const [bottomValue, topValue] = axisRange(profile);
		const span = Math.max(1, topValue - bottomValue);
		const end = Math.max(1, actual?.t.at(-1) ?? profile.seconds);
		const x = (seconds: number) => left + (seconds / end) * plotWidth;
		const y = (value: number) => top + ((topValue - value) / span) * plotHeight;

		context.fillStyle = c.surface;
		context.fillRect(left, top, plotWidth, plotHeight);
		context.fillStyle = c.ink;
		context.font = '12px system-ui, sans-serif';
		context.lineWidth = 1;
		for (let column = 0; column <= 6; column++) {
			const xx = left + (column / 6) * plotWidth;
			const seconds = (column / 6) * end;
			context.fillText(
				`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`,
				xx - 8,
				height - 14
			);
		}

		if (!actual) {
			for (const segment of profile.segments) {
				const x0 = left + (segment.start / profile.seconds) * plotWidth;
				const x1 = left + (segment.end / profile.seconds) * plotWidth;
				const gap = Math.min(4, Math.max(2, (x1 - x0) * 0.08));
				const barLeft = x0 + gap / 2;
				const barRight = x1 - gap / 2;
				const fromValue = segment.fromValue;
				const toValue = segment.toValue;
				const fromY =
					fromValue == null
						? top + plotHeight
						: y(fromValue);
				const toY =
					toValue == null
						? top + plotHeight
						: y(toValue);
				const highY = Math.min(fromY, toY);
				const barTop = highY;
				const barBottom = top + plotHeight;
				const radius = Math.min(6, (barRight - barLeft) / 4);
				context.fillStyle = segmentFill(segment);
				context.globalAlpha =
					segment.phase === 'warmup' || segment.phase === 'cooldown' ? softPhaseOpacity : 1;
				context.beginPath();
				context.moveTo(barLeft, barBottom);
				context.lineTo(barLeft, barTop + radius);
				context.quadraticCurveTo(barLeft, barTop, barLeft + radius, barTop);
				context.lineTo(barRight - radius, barTop);
				context.quadraticCurveTo(barRight, barTop, barRight, barTop + radius);
				context.lineTo(barRight, barBottom);
				context.closePath();
				context.fill();
				context.globalAlpha = 1;
			}
		} else {
			const target = targetSeries(profile);
			if (visibility.target) {
				context.beginPath();
				let started = false;
				for (let i = 0; i < target.t.length; i++) {
					const value = target.value[i];
					if (value == null) {
						started = false;
						continue;
					}
					const xx = x(target.t[i]);
					const yy = y(value);
					if (!started) context.moveTo(xx, yy);
					else context.lineTo(xx, yy);
					started = true;
				}
				context.strokeStyle = c.target;
				context.lineWidth = 2.5;
				context.stroke();
			}
		}

		if (visibility.actual && actual) {
			context.beginPath();
			let started = false;
			for (let i = 0; i < actual.t.length; i++) {
				const value = actual.value[i];
				if (value == null) {
					started = false;
					continue;
				}
				const xx = x(actual.t[i]);
				const yy = y(value);
				if (!started) context.moveTo(xx, yy);
				else context.lineTo(xx, yy);
				started = true;
			}
			context.strokeStyle = c.actual;
			context.lineWidth = 2;
			context.stroke();
		}

		if (cursorT != null) {
			const xx = x(cursorT);
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.strokeStyle = c.cursor;
			context.setLineDash([4, 4]);
			context.stroke();
			context.setLineDash([]);
		}
	}

	/** Draw only measured/prescribed cadence segments in a separate stacked metric chart. */
	function drawCadence() {
		if (!cadenceCanvas) return;
		const segments = profile.segments.filter((segment) => segment.cadence != null);
		if (!segments.length) return;
		const c = colors();
		const rect = cadenceCanvas.getBoundingClientRect();
		const width = Math.max(280, rect.width);
		const chartHeight = 120;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		cadenceCanvas.width = Math.round(width * dpr);
		cadenceCanvas.height = Math.round(chartHeight * dpr);
		const context = cadenceCanvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, chartHeight);
		const left = 8;
		const right = 8;
		const top = 12;
		const bottom = 24;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, chartHeight - top - bottom);
		const values = segments.map((segment) => segment.cadence!);
		const min = Math.min(...values);
		const max = Math.max(...values);
		const span = Math.max(1, max - min);
		const x = (seconds: number) => left + (seconds / profile.seconds) * plotWidth;
		const y = (value: number) => top + ((max - value) / span) * plotHeight;

		context.beginPath();
		let cursor = 0;
		for (const segment of segments) {
			const x0 = x(segment.start);
			const x1 = x(segment.end);
			const yy = y(segment.cadence!);
			if (cursor === 0) context.moveTo(x0, yy);
			else context.lineTo(x0, yy);
			context.lineTo(x1, yy);
			cursor++;
		}
		context.lineTo(x(profile.seconds), top + plotHeight);
		context.lineTo(left, top + plotHeight);
		context.closePath();
		context.fillStyle = c.highlightSoft;
		context.fill();
		context.beginPath();
		cursor = 0;
		for (const segment of segments) {
			const x0 = x(segment.start);
			const x1 = x(segment.end);
			const yy = y(segment.cadence!);
			if (cursor === 0) context.moveTo(x0, yy);
			else context.lineTo(x0, yy);
			context.lineTo(x1, yy);
			cursor++;
		}
		context.strokeStyle = c.highlight;
		context.lineWidth = 2;
		context.stroke();

		context.fillStyle = c.ink;
		context.font = '11px system-ui, sans-serif';
		for (let index = 0; index <= 4; index++) {
			const seconds = (index / 4) * profile.seconds;
			const xx = left + (index / 4) * plotWidth;
			context.fillText(
				`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`,
				xx - (index === 4 ? 24 : 4),
				chartHeight - 6
			);
		}
	}

	function update(t: number) {
		cursorT = t;
		hover = hoverText(t);
		draw();
	}

	function onkeydown(event: KeyboardEvent) {
		const t = keyboardTime(profile, cursorT, event.key);
		if (t == null) return;
		event.preventDefault();
		update(t);
	}

	function pointerMove(event: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const left = 56;
		const plotWidth = Math.max(1, rect.width - left - 14);
		const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / plotWidth));
		update(ratio * (actual?.t.at(-1) ?? profile.seconds));
	}

	onMount(() => {
		draw();
		drawCadence();
		const stopScheme = onColorSchemeChange(() => {
			palette = undefined;
			draw();
			drawCadence();
		});
		if (typeof ResizeObserver === 'undefined') return stopScheme;
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		if (cadenceCanvas) observer.observe(cadenceCanvas);
		return () => {
			observer.disconnect();
			stopScheme();
		};
	});
	$effect(() => {
		void profile;
		void actual;
		void visibility;
		draw();
		drawCadence();
	});
</script>

<div
	class="chart"
	role="slider"
	tabindex="0"
	aria-label="{label}. Arrow keys move between steps, Home and End go to the ends."
	aria-valuemin={0}
	aria-valuemax={profile.seconds}
	aria-valuenow={cursorT ?? 0}
	aria-valuetext={hover || 'Before the first step'}
	{onkeydown}
>
	<canvas
		bind:this={canvas}
		class="canvas"
		aria-label={label}
		style:height="{height}px"
		onpointermove={pointerMove}
	></canvas>
</div>
{#if hover}<p class="hover">{hover}</p>{/if}
{#if profile.segments.some((segment) => segment.cadence != null)}
	<div class="cadence-chart">
		<div class="cadence-head">
			<span class="cadence-dot"></span>
			<strong>Cadence</strong>
			<span>
				Avg:
				<strong>
					{Math.round(
						profile.segments
							.filter((segment) => segment.cadence != null)
							.reduce((total, segment) => total + (segment.cadence ?? 0) * (segment.end - segment.start), 0) /
						Math.max(
							1,
							profile.segments
								.filter((segment) => segment.cadence != null)
								.reduce((total, segment) => total + segment.end - segment.start, 0)
						)
					)} rpm
				</strong>
			</span>
		</div>
		<canvas
			bind:this={cadenceCanvas}
			class="cadence-canvas"
			aria-label="Cadence over time"
		></canvas>
	</div>
{/if}
<p class="keys">Arrow keys move between steps; Home and End go to the ends.</p>

<style>
	.canvas { display: block; width: 100%; }
	.chart { border-radius: 4px; }
	.keys {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		margin: 0;
	}
	.chart:focus-visible ~ .keys {
		position: static;
		width: auto;
		height: auto;
		overflow: visible;
		clip: auto;
	}
	.hover { min-height: 1.4em; margin: 0.25rem 0; font-variant-numeric: tabular-nums; }
	.cadence-chart {
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-border);
	}
	.cadence-head {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.25rem;
		font-size: 0.85rem;
	}
	.cadence-head > span:last-child {
		margin-left: auto;
		color: var(--color-muted);
		font-variant-numeric: tabular-nums;
	}
	.cadence-dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--color-highlight);
	}
	.cadence-canvas {
		display: block;
		width: 100%;
		height: 120px;
	}
</style>
