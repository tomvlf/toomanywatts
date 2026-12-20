<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
	import type { CourseSnapshot } from '../application/use-cases/RideCourse';
	import {
		courseReadout,
		distanceText,
		gradeText,
		profileLine,
		thinProfile
	} from './course-profile';

	/**
	 * The course under the rider: grade, distance, a capped profile with a position marker and
	 * difficulty. The canvas redraws once per snapshot (one per recorder second), never per
	 * sample, and its text alternative is the readout below it.
	 */
	let {
		snapshot,
		points,
		onharder,
		oneasier
	}: {
		snapshot: CourseSnapshot;
		points: readonly ProfilePoint[];
		onharder: () => void;
		oneasier: () => void;
	} = $props();

	const HEIGHT = 96;
	let canvas = $state<HTMLCanvasElement>();
	let colors: Record<'ink' | 'grid' | 'marker', string> | null = null;
	const thin = $derived(thinProfile(points));
	const readout = $derived(courseReadout(snapshot));

	function readPalette() {
		colors = cssColors(document.documentElement, {
			ink: '--color-chart-ink',
			grid: '--color-border',
			marker: '--action'
		});
	}

	function draw() {
		if (!canvas || !colors) return;
		const width = Math.max(200, canvas.getBoundingClientRect().width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(HEIGHT * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, HEIGHT);
		const line = profileLine(thin, snapshot.lengthM, width, HEIGHT - 4);
		if (!line.length) return;
		context.lineWidth = 2;
		context.strokeStyle = colors.ink;
		context.beginPath();
		line.forEach((p, i) => (i ? context.lineTo(p.x, p.y + 2) : context.moveTo(p.x, p.y + 2)));
		context.stroke();
		const x = (snapshot.distanceM / snapshot.lengthM) * width;
		context.lineWidth = 3;
		context.strokeStyle = colors.marker;
		context.beginPath();
		context.moveTo(x, 0);
		context.lineTo(x, HEIGHT);
		context.stroke();
	}

	onMount(() => {
		readPalette();
		draw();
		return onColorSchemeChange(() => {
			readPalette();
			draw();
		});
	});

	$effect(() => {
		// One redraw per snapshot: position, length and profile are the only inputs.
		void snapshot.distanceM;
		void thin;
		draw();
	});
</script>

<section class="course" aria-label="Course">
	<div class="head">
		<p class="name">{snapshot.name}</p>
		<p class="grade">{gradeText(snapshot.grade)}</p>
	</div>
	<canvas bind:this={canvas} height={HEIGHT} aria-label="Course profile. {readout}"></canvas>
	<p class="readout">
		{snapshot.done
			? `Course complete · ${distanceText(snapshot.lengthM)}`
			: `${distanceText(snapshot.distanceM)} of ${distanceText(snapshot.lengthM)}`}
	</p>
	<div class="difficulty">
		<button class="round" aria-label="Easier" disabled={snapshot.difficulty <= 0} onclick={oneasier}>
			−
		</button>
		<p>Difficulty {snapshot.difficulty} %</p>
		<button
			class="round"
			aria-label="Harder"
			disabled={snapshot.difficulty >= 100}
			onclick={onharder}
		>
			+
		</button>
	</div>
	{#if snapshot.trainer.error}<p class="note" role="alert">
			Trainer refused the grade: {snapshot.trainer.error}
		</p>{/if}
</section>

<style>
	.course {
		display: grid;
		gap: 0.5rem;
	}
	.course p {
		margin: 0;
		max-width: none;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.name {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-text);
		overflow-wrap: anywhere;
	}
	.grade {
		font-family: var(--cockpit-figures);
		font-size: 2.25rem;
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
		white-space: nowrap;
	}
	canvas {
		width: 100%;
		height: 6rem;
	}
	.readout {
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
	}
	.difficulty {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.difficulty p {
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
	.round {
		flex: none;
		width: 3.5rem;
		height: 3.5rem;
		padding: 0;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.75rem;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.round:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.note {
		font-size: 1rem;
		color: var(--color-muted);
	}
</style>
