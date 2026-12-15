<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { extent } from '$lib/shared-kernel/arrays';
	import type { ClimbAttemptDto } from '../../application/dto';

	/**
	 * Dependency-free attempt overlay. It draws at most five lines on a 200-bin canvas,
	 * with one pointer/keyboard readout, so it stays bounded on low-power phones.
	 */
	let { attempts }: { attempts: readonly ClimbAttemptDto[] } = $props();
	let metric = $state<'power' | 'speed'>('power');
	let canvas: HTMLCanvasElement;
	let hover = $state('');
	let hoverIndex = $state(100);
	const seriesTokens = ['--color-series-1', '--color-series-2', '--color-series-3', '--color-series-4', '--color-series-5'] as const;
	const tokens = { grid: '--color-border', ink: '--color-chart-ink', cursor: '--color-text' } as const;
	/** Resolved once on mount and on scheme change, so hover redraws never restyle. */
	let colors: string[] = [];
	let palette: Record<keyof typeof tokens, string> | undefined;
	function readPalette() {
		const root = document.documentElement;
		palette = cssColors(root, tokens);
		colors = seriesTokens.map((name) => cssColors(root, { color: name }).color);
	}
	const height = 220;

	const visible = $derived(
		[...attempts].sort((a, b) => b.dateMs - a.dateMs).slice(0, 5)
	);
	const maxDistance = $derived(
		Math.max(
			1,
			...visible.map((attempt) =>
				Math.max(0, ...attempt.profile.map((point) => point.distanceM))
			)
		)
	);

	type Series = Readonly<{ name: string; values: readonly (number | null)[] }>;
	const series = $derived.by(() => {
		const binCount = 200;
		return visible.map((attempt): Series => {
			const points = [...attempt.profile].sort((a, b) => a.distanceM - b.distanceM);
			const values = Array.from({ length: binCount }, (_, index) => {
				const distance = (maxDistance * index) / (binCount - 1);
				let nearest = points[0];
				let nearestDelta = nearest ? Math.abs(nearest.distanceM - distance) : Infinity;
				for (const point of points) {
					const delta = Math.abs(point.distanceM - distance);
					if (delta < nearestDelta) {
						nearest = point;
						nearestDelta = delta;
					}
				}
				if (!nearest) return null;
				if (metric === 'power') return nearest.powerW;
				return nearest.speedMps == null ? null : nearest.speedMps * 3.6;
			});
			return {
				name: attempt.dateMs > 0 ? new Date(attempt.dateMs).toLocaleDateString() : 'Ride',
				values
			};
		});
	});

	/** Draw the five capped series and a one-column readout, never a live per-sample overlay. */
	function draw() {
		if (!canvas || !palette) return;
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
		const measured = series.flatMap((item) =>
			item.values.filter((value): value is number => value != null)
		);
		const range = extent(measured);
		const maxValue = range ? range[1] : metric === 'power' ? 300 : 40;
		const minValue = metric === 'speed' && range ? range[0] : 0;
		const valueSpan = Math.max(1, maxValue - minValue);
		const x = (index: number) => left + (index / 199) * plotWidth;
		const y = (value: number) => top + ((maxValue - value) / valueSpan) * plotHeight;

		context.strokeStyle = palette.grid;
		context.fillStyle = palette.ink;
		context.lineWidth = 1;
		context.font = '12px system-ui, sans-serif';
		for (let row = 0; row <= 4; row++) {
			const yy = top + (row / 4) * plotHeight;
			context.beginPath();
			context.moveTo(left, yy);
			context.lineTo(left + plotWidth, yy);
			context.stroke();
			const value = maxValue - (row / 4) * valueSpan;
			context.fillText(metric === 'power' ? `${Math.round(value)} W` : `${value.toFixed(1)} km/h`, 2, yy + 4);
		}
		for (let column = 0; column <= 6; column++) {
			const xx = left + (column / 6) * plotWidth;
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.stroke();
			context.fillText(((column / 6) * (maxDistance / 1000)).toFixed(1), xx - 8, height - 14);
		}

		for (const [index, item] of series.entries()) {
			context.beginPath();
			let drawing = false;
			for (let point = 0; point < item.values.length; point++) {
				const value = item.values[point];
				if (value == null) {
					drawing = false;
					continue;
				}
				const xx = x(point);
				const yy = y(value);
				if (!drawing) context.moveTo(xx, yy);
				else context.lineTo(xx, yy);
				drawing = true;
			}
			context.strokeStyle = colors[index % colors.length];
			context.lineWidth = 2;
			context.stroke();
		}

		const xx = x(hoverIndex);
		context.beginPath();
		context.moveTo(xx, top);
		context.lineTo(xx, top + plotHeight);
		context.strokeStyle = palette.cursor;
		context.setLineDash([4, 4]);
		context.stroke();
		context.setLineDash([]);
	}

	function updateHover(index: number) {
		hoverIndex = Math.max(0, Math.min(199, index));
		const distance = (hoverIndex / 199) * maxDistance;
		const values = series.map((item) => {
			const value = item.values[hoverIndex];
			if (value == null) return null;
			return `${item.name}: ${metric === 'power' ? `${Math.round(value)} W` : `${value.toFixed(1)} km/h`}`;
		}).filter((value): value is string => value != null);
		hover = `${(distance / 1000).toFixed(2)} km${values.length ? ` · ${values.join(' · ')}` : ''}`;
		draw();
	}

	function pointerMove(event: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const left = 48;
		const plotWidth = Math.max(1, rect.width - left - 14);
		const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / plotWidth));
		updateHover(Math.round(ratio * 199));
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft') updateHover(hoverIndex - 1);
		else if (event.key === 'ArrowRight') updateHover(hoverIndex + 1);
		else if (event.key === 'Home') updateHover(0);
		else if (event.key === 'End') updateHover(199);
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
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			stopScheme();
		};
	});
	$effect(() => {
		void metric;
		void attempts;
		draw();
	});
</script>

<section aria-labelledby="attempt-profile-heading">
	<h2 id="attempt-profile-heading">Attempt profile overlay</h2>
	<div class="controls" role="group" aria-label="Overlay metric">
		<button type="button" aria-pressed={metric === 'power'} onclick={() => (metric = 'power')}>Power</button>
		<button type="button" aria-pressed={metric === 'speed'} onclick={() => (metric = 'speed')}>Speed</button>
	</div>
	<canvas
		bind:this={canvas}
		class="canvas"
		role="slider"
		tabindex="0"
		aria-label="{metric} by distance for recent climb attempts"
		aria-valuemin={0}
		aria-valuemax={maxDistance}
		aria-valuenow={(hoverIndex / 199) * maxDistance}
		aria-valuetext={hover || 'Before the first point'}
		onpointermove={pointerMove}
		onkeydown={keydown}
		onpointerleave={() => (hover = '')}
	></canvas>
	{#if hover}<p class="hover" role="status">{hover}</p>{:else}<p class="hover">Hover or use arrow keys to inspect distance and attempts.</p>{/if}
	<p class="legend" aria-label="Attempt colors">
		{#each visible as attempt, index (attempt.id)}
			<span>
				<span class="chip" style="background: var({seriesTokens[index % seriesTokens.length]})"></span>
				{attempt.dateMs > 0 ? new Date(attempt.dateMs).toLocaleDateString() : 'Ride'}
			</span>
		{/each}
	</p>
</section>

<style>
	section { margin: 1.5rem 0; }
	.controls { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
	.controls button { min-height: 48px; }
	.controls button[aria-pressed='false'] {
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		border: 1px solid var(--color-border-strong);
	}
	.canvas {
		display: block;
		width: 100%;
		height: 220px;
		outline: none;
	}
	.canvas:focus-visible { outline: 3px solid var(--action); outline-offset: 2px; }
	.hover { min-height: 1.4em; margin: 0.25rem 0; }
	.legend { display: flex; flex-wrap: wrap; gap: 0.4rem 0.9rem; font-size: 0.85rem; }
	.chip { display: inline-block; width: 0.7em; height: 0.7em; border-radius: 2px; margin-right: 0.2em; }
</style>
