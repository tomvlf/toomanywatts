<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { formatPace } from '$lib/shared-kernel/units';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { ThresholdEntry } from '../application/dto';

	/**
	 * FTP or threshold pace over time as a step line: each entry holds until the next one,
	 * as the analysis applies it. Typed entries are filled dots, estimates hollow rings.
	 * One series and one marker per entry, drawn on demand, never per frame. The history
	 * table beside it holds the same data.
	 */
	let {
		entries,
		pace,
		label,
		today
	}: {
		entries: readonly ThresholdEntry[];
		pace: boolean;
		label: string;
		/** UTC midnight of today; the last step runs up to it. */
		today: number;
	} = $props();

	const field = $derived(pace ? 'paceSeconds' : 'ftp');
	const points = $derived(
		entries
			.filter((entry) => entry[field] !== null)
			.map((entry) => ({
				at: entry.effectiveFrom,
				value: entry[field]!,
				estimate: (pace ? entry.paceOrigin : entry.ftpOrigin) === 'estimate'
			}))
			.sort((a, b) => a.at - b.at)
	);
	let selected = $state(-1);
	const active = $derived(points[selected] ?? points.at(-1));

	let canvas = $state<HTMLCanvasElement>();
	const tokens = {
		grid: '--color-border',
		ink: '--color-chart-ink',
		line: '--color-series-1',
		surface: '--color-surface',
		cursor: '--color-text'
	} as const;
	let palette: Record<keyof typeof tokens, string> | undefined;
	const height = 220;
	const margin = { left: 56, right: 16, top: 14, bottom: 30 };

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	const show = (value: number) => (pace ? formatPace(value) : `${value} W`);
	const describe = (point: (typeof points)[number]) =>
		`${isoDate(point.at)}: ${show(point.value)}${point.estimate ? ', estimated' : ''}`;

	/** Scales for the current width; faster paces plot higher, like higher watts. */
	function scales(width: number) {
		const first = points[0]!.at;
		const last = Math.max(today, points.at(-1)!.at);
		const span = Math.max(86_400_000, last - first);
		const values = points.map((point) => point.value);
		const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.15);
		const low = Math.min(...values) - pad;
		const high = Math.max(...values) + pad;
		const plotWidth = Math.max(1, width - margin.left - margin.right);
		const plotHeight = height - margin.top - margin.bottom;
		return {
			first,
			last,
			low,
			high,
			x: (at: number) => margin.left + ((at - first) / span) * plotWidth,
			y: (value: number) =>
				margin.top + ((pace ? value - low : high - value) / (high - low)) * plotHeight,
			plotWidth,
			plotHeight
		};
	}

	function draw() {
		if (!canvas || !palette || points.length < 2) return;
		const width = Math.max(280, canvas.getBoundingClientRect().width);
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, height);
		const s = scales(width);
		context.font = '12px system-ui, sans-serif';
		context.lineWidth = 1;
		context.strokeStyle = palette.grid;
		context.fillStyle = palette.ink;
		for (let row = 0; row <= 3; row++) {
			const value = s.high - (row / 3) * (s.high - s.low);
			const y = s.y(value);
			context.beginPath();
			context.moveTo(margin.left, y);
			context.lineTo(margin.left + s.plotWidth, y);
			context.stroke();
			context.fillText(
				pace ? formatPace(Math.round(value)).replace(' min/km', '') : `${Math.round(value)} W`,
				4,
				y + 4
			);
		}
		context.textAlign = 'start';
		context.fillText(isoDate(s.first), margin.left, height - 8);
		context.textAlign = 'end';
		context.fillText(isoDate(s.last), margin.left + s.plotWidth, height - 8);
		context.textAlign = 'start';

		context.strokeStyle = palette.line;
		context.lineWidth = 2.5;
		context.beginPath();
		points.forEach((point, index) => {
			const x = s.x(point.at);
			const y = s.y(point.value);
			if (index === 0) context.moveTo(x, y);
			else context.lineTo(x, y);
			const next = points[index + 1]?.at ?? s.last;
			context.lineTo(s.x(next), y);
		});
		context.stroke();

		points.forEach((point) => {
			context.beginPath();
			context.arc(s.x(point.at), s.y(point.value), 5, 0, Math.PI * 2);
			context.fillStyle = point.estimate ? palette!.surface : palette!.line;
			context.fill();
			context.lineWidth = 2;
			context.strokeStyle = palette!.line;
			context.stroke();
		});

		if (active && selected >= 0) {
			const x = s.x(active.at);
			context.strokeStyle = palette.cursor;
			context.lineWidth = 1;
			context.setLineDash([4, 4]);
			context.beginPath();
			context.moveTo(x, margin.top);
			context.lineTo(x, margin.top + s.plotHeight);
			context.stroke();
			context.setLineDash([]);
		}
	}

	function pick(event: PointerEvent) {
		if (!canvas || points.length < 2) return;
		const rect = canvas.getBoundingClientRect();
		const s = scales(Math.max(280, rect.width));
		const x = event.clientX - rect.left;
		let best = 0;
		points.forEach((point, index) => {
			if (Math.abs(s.x(point.at) - x) < Math.abs(s.x(points[best]!.at) - x)) best = index;
		});
		selected = best;
	}

	function key(event: KeyboardEvent) {
		const last = points.length - 1;
		const from = selected < 0 ? last : selected;
		const moves: Record<string, number> = {
			ArrowLeft: Math.max(0, from - 1),
			ArrowRight: Math.min(last, from + 1),
			Home: 0,
			End: last
		};
		if (!(event.key in moves)) return;
		event.preventDefault();
		selected = moves[event.key]!;
	}

	onMount(() => {
		palette = cssColors(document.documentElement, tokens);
		const stop = onColorSchemeChange(() => {
			palette = cssColors(document.documentElement, tokens);
			draw();
		});
		draw();
		return stop;
	});

	// The canvas only exists from the second entry on, so observe it when it appears.
	$effect(() => {
		if (!canvas) return;
		const resize = new ResizeObserver(() => draw());
		resize.observe(canvas);
		return () => resize.disconnect();
	});

	$effect(() => {
		void points;
		void selected;
		draw();
	});

	// A new sport or a saved entry starts at the newest point again.
	$effect(() => {
		void entries;
		selected = -1;
	});
</script>

<figure class="chart">
	<figcaption>How your {label} {pace ? 'threshold pace' : 'FTP'} has changed</figcaption>
	{#if points.length < 2}
		<p>
			{points.length
				? `One entry so far (${describe(points[0]!)}). The chart appears from the second entry.`
				: 'No entries yet.'}
		</p>
	{:else}
		<canvas
			bind:this={canvas}
			{height}
			tabindex="0"
			role="slider"
			aria-label={`${label} ${pace ? 'threshold pace' : 'FTP'} entries, oldest to newest`}
			aria-valuemin={0}
			aria-valuemax={points.length - 1}
			aria-valuenow={selected < 0 ? points.length - 1 : selected}
			aria-valuetext={active ? describe(active) : ''}
			onpointermove={pick}
			onpointerdown={pick}
			onkeydown={key}
		></canvas>
		<p class="readout" aria-hidden="true">{active ? describe(active) : ''}</p>
		<p class="legend">
			<span class="dot" aria-hidden="true"></span> Typed
			<span class="ring" aria-hidden="true"></span> Estimated
		</p>
	{/if}
</figure>

<style>
	.chart {
		margin: 1rem 0;
	}
	figcaption {
		font-weight: 650;
		font-size: 1.05rem;
		margin-bottom: 0.5rem;
	}
	canvas {
		display: block;
		width: 100%;
		max-width: 44rem;
		height: 220px;
		touch-action: pan-y;
	}
	.readout {
		min-height: 1.5em;
		margin: 0.25rem 0 0;
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.legend {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0.25rem 0 0;
		font-size: 0.95rem;
	}
	.dot,
	.ring {
		display: inline-block;
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		border: 2px solid var(--color-series-1);
	}
	.dot {
		background: var(--color-series-1);
	}
	.ring {
		margin-left: 0.75rem;
		background: var(--color-surface);
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
