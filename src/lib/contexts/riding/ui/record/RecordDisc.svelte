<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import {
		dialRests,
		drawRecord,
		Groove,
		measureRecord,
		restDial,
		turnDial,
		wattSlack,
		type Dial,
		type Reading,
		type RecordFrame,
		type RecordPaint,
		type Slack
	} from './record';
	import { recordPaint, RECORD_TOKENS } from './paint';
	import type { RideDisc } from './ride-pieces';

	/**
	 * The record itself: the only component that touches a canvas. It draws the vinyl, the
	 * prescription's pieces, the engraved line of what was ridden, the needle and the label's
	 * circle, and lays the label's text over the middle as HTML. A new reading starts the label
	 * gliding toward it (once per animation frame, with the real time, never longer than 0.25 s
	 * per step); reduced motion jumps instead. Under 120 px either way it draws nothing.
	 */
	let {
		disc,
		road = false,
		ring,
		reading,
		slack = wattSlack,
		label,
		history,
		count,
		threshold = null,
		bias = 1,
		flush = false
	}: {
		/** The disc to draw: its pieces, its length and where the ride is on it. */
		disc: RideDisc;
		/** A course disc's tones are the road's steepness bands, not the power zones. */
		road?: boolean;
		/** Whether the middle is a ring with a target; the dial exists only with it. */
		ring: boolean;
		/** What the label follows now; null when there is no reading, so nothing looks on target. */
		reading: Reading | null;
		/** How far from the target still counts as on it. */
		slack?: Slack;
		/** The text in the middle: the reading and what it is against. */
		label: { value: string; sub: string };
		/** One entry per recorded second: where the ride was, and the reading, or null. */
		history: readonly { x: number; value: number | null }[];
		/** How many entries of `history` are recorded so far; the rest may still grow. */
		count: number;
		/** The FTP, or the threshold speed when running; null draws no engraved line. */
		threshold?: number | null;
		/** The workout's intensity, 1 as prescribed. */
		bias?: number;
		/** Keep the canvas inside its cell; while riding it reaches 16 px past both sides. */
		flush?: boolean;
	} = $props();

	let wrapper = $state<HTMLDivElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let size = $state({ w: 0, h: 0 });
	let paint = $state<RecordPaint | null>(null);

	// The dial and the groove are plain state: only the canvas shows them, so no binding reads
	// them and no effect can loop on them.
	let dial: Dial | null = null;
	let groove = new Groove();
	let seen = 0;
	let path: Path2D | null = null;
	let pathKey = '';
	let raf = 0;
	let reduced = false;

	const canvasSize = () => ({ w: size.w + (flush ? 0 : 32), h: size.h });

	/** The engraved line, rebuilt when it grew, or the size, length or threshold changed. */
	function groovePath(w: number, h: number): Path2D | null {
		if (threshold === null || threshold <= 0) return null;
		if (count < seen) {
			// A new ride on the same component: start the line over.
			groove = new Groove();
			seen = 0;
			path = null;
			pathKey = '';
		}
		while (seen < count && seen < history.length) {
			const point = history[seen]!;
			groove.add(point.x, point.value);
			seen++;
		}
		const key = `${w}x${h}:${disc.total}:${threshold}:${seen}`;
		if (path && key === pathKey) return path;
		const { inner, deep } = measureRecord(w, h, ring);
		const next = new Path2D();
		groove.path(next, { total: disc.total, threshold, inner, deep });
		path = next;
		pathKey = key;
		return path;
	}

	function draw() {
		if (!canvas || !paint || !wrapper) return;
		const { w, h } = canvasSize();
		if (size.w < 120 || size.h < 120) {
			// Too small to read: draw nothing rather than a smudge.
			if (canvas.width !== 0) {
				canvas.width = 0;
				canvas.height = 0;
			}
			return;
		}
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const bitmapW = Math.round(w * dpr);
		const bitmapH = Math.round(h * dpr);
		if (canvas.width !== bitmapW || canvas.height !== bitmapH) {
			canvas.width = bitmapW;
			canvas.height = bitmapH;
		}
		const c = canvas.getContext('2d');
		if (!c) return;
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.clearRect(0, 0, w, h);
		const frame: RecordFrame = {
			width: w,
			height: h,
			total: disc.total,
			pieces: disc.pieces,
			at: disc.at,
			unplanned: disc.unplanned,
			bias,
			groove: groovePath(w, h),
			middle: ring ? { kind: 'ring', dial } : { kind: 'plain' }
		};
		drawRecord(c, frame, paint);
	}

	/** The ring's radius in CSS pixels, for knowing when the label has come to rest. */
	function ringRadius(): number {
		const { w, h } = canvasSize();
		return measureRecord(w, h, true).ring;
	}

	/** Start the label gliding toward a new reading; reduced motion jumps instead. */
	function glide() {
		cancelAnimationFrame(raf);
		if (!paint) return;
		const labels = paint.labels;
		if (!reading) {
			dial = null;
			draw();
			return;
		}
		// The first reading of a ride starts on target, then glides to where it really is.
		if (!dial) dial = restDial(reading, labels);
		if (reduced) {
			dial = turnDial(dial, reading, labels, Infinity, slack);
			draw();
			return;
		}
		let last = performance.now();
		const step = (now: number) => {
			const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
			last = now;
			if (!dial || !reading) return;
			dial = turnDial(dial, reading, labels, dt, slack);
			draw();
			if (dialRests(dial, reading, labels, ringRadius(), slack)) {
				dial = turnDial(dial, reading, labels, Infinity, slack);
				draw();
				return;
			}
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
	}

	onMount(() => {
		const resolve = () => {
			paint = recordPaint(cssColors(document.documentElement, RECORD_TOKENS), road);
			draw();
		};
		resolve();
		const stopScheme = onColorSchemeChange(resolve);
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		reduced = motion.matches;
		const onMotion = () => (reduced = motion.matches);
		motion.addEventListener('change', onMotion);
		if (typeof ResizeObserver === 'undefined') {
			return () => {
				stopScheme();
				motion.removeEventListener('change', onMotion);
				cancelAnimationFrame(raf);
			};
		}
		const observer = new ResizeObserver((entries) => {
			const box = entries[0]?.contentRect;
			if (box) size = { w: box.width, h: box.height };
		});
		if (wrapper) observer.observe(wrapper);
		return () => {
			observer.disconnect();
			stopScheme();
			motion.removeEventListener('change', onMotion);
			cancelAnimationFrame(raf);
		};
	});

	// One draw per reading, resize, action or color change; the glide draws its own frames.
	$effect(() => {
		void [disc, size, paint, history, count, threshold, ring, bias, road, label];
		draw();
	});
	$effect(() => {
		void [reading, paint, slack];
		glide();
	});
</script>

<div class="disc-wrap" bind:this={wrapper}>
	<canvas class="disc-canvas" class:flush bind:this={canvas} aria-hidden="true"></canvas>
	<div class="disc-label" class:aim={ring} class:empty={!label.value && !label.sub}>
		<b class="disc-value">{label.value}</b>
		<span class="disc-sub">{label.sub}</span>
	</div>
</div>

<style>
	.disc-wrap {
		position: relative;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}
	.disc-canvas {
		position: absolute;
		inset: 0 -16px;
		width: calc(100% + 32px);
		height: 100%;
	}
	.disc-canvas.flush {
		inset: 0;
		width: 100%;
	}
	.disc-label {
		position: absolute;
		inset: 6px 0 -6px;
		display: grid;
		place-content: center;
		text-align: center;
		container-type: size;
		pointer-events: none;
		color: var(--color-record-ink);
	}
	.disc-label.empty {
		display: none;
	}
	.disc-value {
		font-size: min(25cqw, 25cqh);
		line-height: 0.88;
		font-weight: 700;
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
	}
	.disc-sub {
		font-size: min(9.5cqw, 9.5cqh);
		line-height: 1.1;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	/* Inside the target ring there is a little less room. */
	.aim .disc-value {
		font-size: min(23cqw, 23cqh);
	}
	.aim .disc-sub {
		font-size: min(8.5cqw, 8.5cqh);
	}
</style>
