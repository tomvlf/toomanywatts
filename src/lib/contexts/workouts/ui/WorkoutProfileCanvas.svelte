<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import type { ActualSeries, ChartVisibility } from './viz/chart-config';
	import { cursorHover } from './viz/chart-config';
	import {
		axisRange,
		targetSeries
	} from './viz/profile-chart';
	import { keyboardTime } from './viz/profile-table';
	import { zoneFill } from './viz/palette';

	/**
	 * Dependency-free stepped target profile. It redraws from at most 1,800 capped
	 * points, overlays actual readings on the same timeline and exposes one keyboard
	 * slider readout; no chart library intercepts or extends outside its host.
	 */
	let {
		profile,
		actual = null,
		visibility,
		label
	}: {
		profile: WorkoutProfileDto;
		actual?: ActualSeries | null;
		visibility: ChartVisibility;
		label: string;
	} = $props();

	let canvas: HTMLCanvasElement;
	let hover = $state('');
	let cursorT = $state<number | null>(null);
	const height = 260;

	function hoverText(t: number | null): string {
		return cursorHover(profile, t);
	}

	function draw() {
		if (!canvas) return;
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

		context.fillStyle = '#ffffff';
		context.fillRect(left, top, plotWidth, plotHeight);
		context.strokeStyle = '#d6e0eb';
		context.fillStyle = '#53687a';
		context.font = '12px system-ui, sans-serif';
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
			const seconds = (column / 6) * end;
			context.fillText(
				`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`,
				xx - 8,
				height - 14
			);
		}

		for (const band of profile.bands) {
			const bottomBand = band.to == null ? top : y(band.to);
			const topBand = y(band.from);
			context.fillStyle = zoneFill(band.zone);
			context.fillRect(left, Math.min(bottomBand, topBand), plotWidth, Math.abs(bottomBand - topBand));
		}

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
			context.strokeStyle = '#12395e';
			context.lineWidth = 2.5;
			context.stroke();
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
			context.strokeStyle = '#8a4d00';
			context.lineWidth = 2;
			context.stroke();
		}

		if (cursorT != null) {
			const xx = x(cursorT);
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.strokeStyle = '#102952';
			context.setLineDash([4, 4]);
			context.stroke();
			context.setLineDash([]);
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
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		return () => observer.disconnect();
	});
	$effect(() => {
		void profile;
		void actual;
		void visibility;
		draw();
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
		onpointermove={pointerMove}
	></canvas>
</div>
{#if hover}<p class="hover">{hover}</p>{/if}
<p class="keys">Arrow keys move between steps; Home and End go to the ends.</p>

<style>
	.canvas { display: block; width: 100%; height: 260px; }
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
</style>
