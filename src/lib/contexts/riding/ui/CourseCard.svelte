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
		<button
			class="secondary"
			aria-label="Easier"
			disabled={snapshot.difficulty <= 0}
			onclick={oneasier}
		>
			−
		</button>
		<p>Difficulty {snapshot.difficulty} %</p>
		<button
			class="secondary"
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
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.grade {
		font-size: 2rem;
		font-variant-numeric: tabular-nums;
	}
	canvas {
		width: 100%;
		height: 6rem;
	}
	.readout {
		font-variant-numeric: tabular-nums;
	}
	.difficulty {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.difficulty button {
		min-width: 3rem;
		min-height: 3rem;
		font-size: 1.25rem;
	}
</style>
