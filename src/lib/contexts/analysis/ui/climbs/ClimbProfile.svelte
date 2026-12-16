<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { extent } from '$lib/shared-kernel/arrays';
	import type { TrackProfile } from '../../application/dto';
	import { GRADE_CLASSES, categoryColor, km, metres, percent } from './palette';

	/**
	 * Dependency-free canvas elevation profile. The 600-point DTO is already capped,
	 * so redraw work stays small on low-power phones. Grade bands fill and stroke in the
	 * scheme's grade tokens and redraw on a scheme change; bracket overlays remain DOM
	 * labels while the canvas owns data.
	 */
	let {
		profile,
		selectedId = null,
		label = 'Elevation profile',
		height = 300
	}: {
		profile: TrackProfile;
		selectedId?: string | null;
		label?: string;
		height?: number;
	} = $props();

	let canvas: HTMLCanvasElement;
	/** Chart ink and grade colours of the active scheme, read once per scheme change. */
	let colors: Record<'ink' | 'grid' | 'cursor', string> | undefined;
	let grades: string[] = [];
	const readPalette = () => {
		const root = document.documentElement;
		colors = cssColors(root, {
			ink: '--color-chart-ink',
			grid: '--color-border',
			cursor: '--color-text'
		});
		const resolved = cssColors(
			root,
			Object.fromEntries(GRADE_CLASSES.map((band, index) => [index, band.token])) as Record<
				string,
				`--${string}`
			>
		);
		grades = GRADE_CLASSES.map((_, index) => resolved[index]!);
	};
	let hover = $state('');
	let hoverIndex = $state(0);

	type Point = Readonly<{ distanceM: number; elevationM: number; run: number }>;
	const points = $derived.by(() => {
		const flat: Point[] = [];
		for (const [runIndex, run] of profile.runs.entries())
			for (let i = 0; i < run.distM.length; i++)
				flat.push({
					distanceM: run.distM[i],
					elevationM: run.ele[i],
					run: runIndex
				});
		return flat;
	});

	let brackets = $derived(
		profile.climbs.map((climb) => ({
			...climb,
			selected: selectedId == null || climb.id === selectedId,
			from: profile.totalM > 0 ? (climb.startM / profile.totalM) * 100 : 0,
			width: profile.totalM > 0 ? ((climb.endM - climb.startM) / profile.totalM) * 100 : 0
		}))
	);

	/** Find the local grade against the measured predecessor inside the same run. */
	function localGrade(index: number): number {
		const point = points[index];
		if (!point) return 0;
		for (let i = index - 1; i >= 0; i--) {
			const previous = points[i];
			if (previous.run !== point.run) break;
			const distance = point.distanceM - previous.distanceM;
			return distance > 0 ? ((point.elevationM - previous.elevationM) / distance) * 100 : 0;
		}
		return 0;
	}

	/** Draw only the bounded measured runs, using Canvas 2D instead of a library overlay. */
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

		const left = 48;
		const right = 14;
		const top = 12;
		const bottom = 38;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, height - top - bottom);
		const elev = points.map((point) => point.elevationM);
		const range = extent(elev);
		const minElevation = range ? Math.floor(range[0] / 10) * 10 : 0;
		const maxElevation = range ? Math.ceil(range[1] / 10) * 10 : 100;
		const elevationSpan = Math.max(1, maxElevation - minElevation);
		const distanceSpan = Math.max(1, profile.totalM);
		const x = (distanceM: number) => left + (distanceM / distanceSpan) * plotWidth;
		const y = (elevationM: number) =>
			top + ((maxElevation - elevationM) / elevationSpan) * plotHeight;

		if (!colors) return;
		const { ink, grid } = colors;
		context.font = '12px system-ui, sans-serif';
		context.fillStyle = ink;
		context.strokeStyle = grid;
		context.lineWidth = 1;
		for (let row = 0; row <= 4; row++) {
			const yy = top + (row / 4) * plotHeight;
			context.beginPath();
			context.moveTo(left, yy);
			context.lineTo(left + plotWidth, yy);
			context.stroke();
			const value = maxElevation - (row / 4) * elevationSpan;
			context.fillText(`${Math.round(value)} m`, 2, yy + 4);
		}
		for (let column = 0; column <= 6; column++) {
			const xx = left + (column / 6) * plotWidth;
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.stroke();
			const kmValue = (column / 6) * (distanceSpan / 1000);
			context.fillText(kmValue.toFixed(1), xx - 8, height - 14);
		}

		for (const run of profile.runs) {
			if (run.distM.length < 2) continue;
			for (let i = 1; i < run.distM.length; i++) {
				const x0 = x(run.distM[i - 1]);
				const x1 = x(run.distM[i]);
				const y0 = y(run.ele[i - 1]);
				const y1 = y(run.ele[i]);
				const grade =
					run.distM[i] > run.distM[i - 1]
						? ((run.ele[i] - run.ele[i - 1]) / (run.distM[i] - run.distM[i - 1])) * 100
						: 0;
				const bandIndex = GRADE_CLASSES.findIndex((entry) => Math.abs(grade) < entry.max);
				const bandColor = grades[bandIndex < 0 ? GRADE_CLASSES.length - 1 : bandIndex]!;
				context.beginPath();
				context.moveTo(x0, y0);
				context.lineTo(x1, y1);
				context.lineTo(x1, top + plotHeight);
				context.lineTo(x0, top + plotHeight);
				context.closePath();
				context.globalAlpha = 0.72;
				context.fillStyle = bandColor;
				context.fill();
				context.globalAlpha = 1;
				context.beginPath();
				context.moveTo(x0, y0);
				context.lineTo(x1, y1);
				context.lineTo(x1, top + plotHeight);
				context.strokeStyle = bandColor;
				context.lineWidth = 2;
				context.stroke();
			}
		}

		if (points[hoverIndex]) {
			const point = points[hoverIndex];
			const xx = x(point.distanceM);
			context.beginPath();
			context.moveTo(xx, top);
			context.lineTo(xx, top + plotHeight);
			context.strokeStyle = colors.cursor;
			context.setLineDash([4, 4]);
			context.stroke();
			context.setLineDash([]);
		}
	}

	function updateHoverFromIndex(index: number) {
		const bounded = Math.max(0, Math.min(points.length - 1, index));
		hoverIndex = bounded;
		const point = points[bounded];
		if (!point) {
			hover = '';
			return;
		}
		hover = `${km(point.distanceM)} · ${metres(point.elevationM)} · ${percent(localGrade(bounded))}`;
		draw();
	}

	function pointerMove(event: PointerEvent) {
		if (!points.length) return;
		const rect = canvas.getBoundingClientRect();
		const left = 48;
		const plotWidth = Math.max(1, rect.width - left - 14);
		const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / plotWidth));
		const distance = ratio * profile.totalM;
		let nearest = 0;
		let nearestDelta = Infinity;
		for (let i = 0; i < points.length; i++) {
			const delta = Math.abs(points[i].distanceM - distance);
			if (delta < nearestDelta) {
				nearest = i;
				nearestDelta = delta;
			}
		}
		updateHoverFromIndex(nearest);
	}

	function keydown(event: KeyboardEvent) {
		if (!points.length) return;
		if (event.key === 'ArrowLeft') updateHoverFromIndex(hoverIndex - 1);
		else if (event.key === 'ArrowRight') updateHoverFromIndex(hoverIndex + 1);
		else if (event.key === 'Home') updateHoverFromIndex(0);
		else if (event.key === 'End') updateHoverFromIndex(points.length - 1);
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
		void profile;
		void height;
		draw();
	});
</script>

<div class="profile">
	<canvas
		bind:this={canvas}
		class="canvas"
		role="slider"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={profile.totalM}
		aria-valuenow={points[hoverIndex]?.distanceM ?? 0}
		aria-valuetext={hover || 'Before the first point'}
		tabindex="0"
		onpointermove={pointerMove}
		onkeydown={keydown}
		onpointerleave={() => (hover = '')}
	></canvas>
	{#each brackets as bracket (bracket.id)}
		<span
			class="bracket"
			class:selected={bracket.selected}
			data-climb={bracket.id}
			style="left: {bracket.from}%; width: {bracket.width}%; border-color: {categoryColor(
				bracket.category
			)}"
			title="{km(bracket.startM)}-{km(bracket.endM)}, {metres(bracket.gain)}, {percent(
				bracket.avgGrade
			)}"
		></span>
	{/each}
</div>
{#if hover}<p class="hover" role="status">{hover}</p>{/if}
<p class="legend">
	{#each GRADE_CLASSES as band, index (band.label)}{#if index}<span aria-hidden="true">
				·
			</span>{/if}<span>
			<span class="chip" style="background: {band.color}"></span>{band.label}
		</span>{/each}
</p>

<style>
	.profile {
		position: relative;
		overflow: hidden;
		isolation: isolate;
	}
	.canvas {
		display: block;
		position: relative;
		width: 100%;
		height: var(--profile-height, 300px);
		overflow: hidden;
		outline: none;
	}
	.canvas:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 2px;
	}
	.bracket {
		position: absolute;
		top: 0;
		height: 100%;
		pointer-events: none;
		border-left: 2px solid;
		border-right: 2px solid;
		border-radius: 3px;
		opacity: 0.35;
	}
	.bracket.selected {
		opacity: 1;
		box-shadow: 0 0 0 2px var(--color-overlay);
	}
	.hover {
		min-height: 1.4em;
		margin: 0.25rem 0;
	}
	.legend {
		font-size: 0.85rem;
	}
	.chip {
		display: inline-block;
		width: 0.7em;
		height: 0.7em;
		border-radius: 2px;
		margin-right: 0.2em;
	}
</style>
