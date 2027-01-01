<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import { extent } from '$lib/shared-kernel/arrays';
	import type { ClimbBandProfile, GradeBand } from '../../application/dto';
	import { GRADE_CLASSES, gradeClassLabel, km } from './palette';
	import { messages } from '../messages';

	/** The profile's words. */
	const m = messages();

	/**
	 * The climb alone, the way col sites draw it: fixed-length stretches filled in the scheme's
	 * grade colour and labelled with their average grade, a grey lead-in and run-out, and a
	 * table holding the same stretches. Bands come from the query, so a redraw only paints.
	 */
	let {
		profile,
		label = m.climb_profile,
		height = 260
	}: { profile: ClimbBandProfile; label?: string; height?: number } = $props();

	/** The drawing on the page. */
	let canvas: HTMLCanvasElement;
	/** The colors for words and lines. */
	let colors: Record<'ink' | 'grid' | 'cursor', string> | undefined;
	/** The color of each class of steepness. */
	let grades: string[] = [];

	/** The class a steepness belongs to; -1 when unknown. */
	const classOf = (grade: number | null) => {
		if (grade == null) return -1;
		const index = GRADE_CLASSES.findIndex((band) => Math.abs(grade) < band.max);
		return index < 0 ? GRADE_CLASSES.length - 1 : index;
	};
	/** A steepness in percent; "--" when unknown. */
	const gradeText = (grade: number | null) =>
		grade == null ? '--' : `${formatNumber(grade, 1, true)}%`;
	/** From where to where a stretch goes, in words. */
	const stretch = (band: GradeBand) => m.between(km(band.startM), km(band.endM));

	/** The steepest stretch; null when none is known. */
	const steepest = $derived(
		profile.bands.reduce<GradeBand | null>(
			(best, band) =>
				band.grade != null && (best?.grade == null || band.grade > best.grade) ? band : best,
			null
		)
	);
	/** The drawing in one sentence, for people who hear the page. */
	const summary = $derived(
		steepest
			? m.profile_summary_steepest(
					label,
					km(profile.lengthM),
					profile.bands.length,
					gradeText(steepest.grade),
					stretch(steepest)
				)
			: m.profile_summary_plain(label, km(profile.lengthM), profile.bands.length)
	);

	/** Reads the colors again, for example after a change to dark. */
	function readPalette() {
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
	}

	/** Draws the climb. */
	function draw() {
		if (!canvas || !colors) return;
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
		const bottom = 44;
		const plotWidth = Math.max(1, width - left - right);
		const plotHeight = Math.max(1, height - top - bottom);
		const base = top + plotHeight;
		const range = extent(profile.runs.flatMap((run) => run.ele));
		const minElevation = range ? Math.floor(range[0] / 10) * 10 : 0;
		const maxElevation = range ? Math.ceil(range[1] / 10) * 10 : 100;
		const elevationSpan = Math.max(1, maxElevation - minElevation);
		const distanceSpan = Math.max(1, profile.toM - profile.fromM);
		/** The place from left to right for a distance. */
		const x = (metres: number) => left + ((metres - profile.fromM) / distanceSpan) * plotWidth;
		/** The place from top to bottom for a height. */
		const y = (elevation: number) =>
			top + ((maxElevation - elevation) / elevationSpan) * plotHeight;

		context.font = `12px ${getComputedStyle(canvas).fontFamily}`;
		context.lineWidth = 1;
		context.strokeStyle = colors.grid;
		context.fillStyle = colors.ink;
		for (let row = 0; row <= 4; row++) {
			const yy = top + (row / 4) * plotHeight;
			context.beginPath();
			context.moveTo(left, yy);
			context.lineTo(left + plotWidth, yy);
			context.stroke();
			context.fillText(`${Math.round(maxElevation - (row / 4) * elevationSpan)} m`, 2, yy + 4);
		}

		const areas = profile.runs.map((run) => {
			const path = new Path2D();
			path.moveTo(x(run.distM[0]), base);
			for (let i = 0; i < run.distM.length; i++) path.lineTo(x(run.distM[i]), y(run.ele[i]));
			path.lineTo(x(run.distM[run.distM.length - 1]), base);
			path.closePath();
			return path;
		});
		/** Fill the area under the profile between two metres in one colour. */
		const fillSpan = (from: number, to: number, color: string, alpha: number) => {
			context.save();
			context.beginPath();
			context.rect(x(from), top, x(to) - x(from), plotHeight);
			context.clip();
			context.globalAlpha = alpha;
			context.fillStyle = color;
			for (const area of areas) context.fill(area);
			context.restore();
		};
		fillSpan(profile.fromM, 0, colors.grid, 0.6);
		fillSpan(profile.lengthM, profile.toM, colors.grid, 0.6);
		for (const band of profile.bands) {
			const index = classOf(band.grade);
			fillSpan(band.startM, band.endM, index < 0 ? colors.grid : grades[index]!, 0.85);
		}

		context.strokeStyle = colors.ink;
		context.lineWidth = 1.5;
		for (const run of profile.runs) {
			context.beginPath();
			for (let i = 0; i < run.distM.length; i++) {
				if (i) context.lineTo(x(run.distM[i]), y(run.ele[i]));
				else context.moveTo(x(run.distM[i]), y(run.ele[i]));
			}
			context.stroke();
		}

		// Band edges, then each band's grade under the plot where it fits.
		context.lineWidth = 1;
		context.strokeStyle = colors.cursor;
		context.textAlign = 'center';
		context.fillStyle = colors.ink;
		for (const band of profile.bands) {
			const x0 = x(band.startM);
			const x1 = x(band.endM);
			context.beginPath();
			context.moveTo(x0, top);
			context.lineTo(x0, base);
			context.setLineDash(band.startM === 0 ? [] : [2, 4]);
			context.stroke();
			if (x1 - x0 >= 34) context.fillText(gradeText(band.grade), (x0 + x1) / 2, base + 16);
		}
		context.setLineDash([]);
		context.beginPath();
		context.moveTo(x(profile.lengthM), top);
		context.lineTo(x(profile.lengthM), base);
		context.stroke();
		context.fillStyle = colors.ink;
		context.fillText(m.foot, x(0), height - 6);
		context.fillText(m.top_label(km(profile.lengthM)), x(profile.lengthM), height - 6);
		context.textAlign = 'start';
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

<div class="profile" role="img" aria-label={summary}>
	<canvas bind:this={canvas} class="canvas" style="--profile-height: {height}px"></canvas>
</div>
<p class="legend">
	{#each GRADE_CLASSES as band, index (index)}{#if index}<span aria-hidden="true">
				·
			</span>{/if}<span>
			<span class="chip" style="background: {band.color}"></span>{gradeClassLabel(index)}
		</span>{/each}
</p>
<table>
	<caption>{m.grade_by_stretch}</caption>
	<thead>
		<tr>
			<th scope="col">{m.from}</th>
			<th scope="col">{m.to}</th>
			<th scope="col">{m.stat_average_grade}</th>
		</tr>
	</thead>
	<tbody>
		{#each profile.bands as band (band.startM)}
			{const index = $derived(classOf(band.grade))}
			<tr>
				<td>{km(band.startM)}</td>
				<td>{km(band.endM)}</td>
				<td>
					{#if index >= 0}<span class="chip" style="background: {GRADE_CLASSES[index].color}"
						></span>{/if}{gradeText(band.grade)}
				</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.canvas {
		display: block;
		width: 100%;
		height: var(--profile-height, 260px);
	}
	.legend {
		font-size: 0.85rem;
	}
	.chip {
		display: inline-block;
		width: 0.7em;
		height: 0.7em;
		border-radius: 2px;
		margin-right: 0.3em;
	}
	table {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	caption {
		text-align: start;
		font-weight: 600;
		padding-bottom: 0.25rem;
	}
	th,
	td {
		padding: 0.25rem 0.75rem 0.25rem 0;
		text-align: start;
	}
</style>
