<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import {
		activityMinutes,
		type ActivityListItemDto,
		type Block,
		type Period
	} from '../../application/queries/activity-calendar';
	import { MOVE_MS, blend, paint, sportColor, type Drawn } from './blocks-canvas';
	import { mainValue } from './labels';
	import SportIcon from './SportIcon.svelte';

	/**
	 * The activities of one period as blocks on a canvas, as tall as they were long, with a real
	 * button over every column. A change of period moves the blocks to their new places. The
	 * canvas keeps its full size; `height` only says how high the blocks may stand on the floor,
	 * so shrinking them while the list scrolls costs one drawing and no layout.
	 */
	let {
		period,
		blocks,
		columns,
		height,
		full,
		here,
		itemOf,
		locale,
		pick
	}: {
		period: Period;
		blocks: readonly Block[];
		/** One per button; its columns are `start` to `start + count - 1` of the period. */
		columns: readonly {
			start: number;
			count: number;
			label: string;
			name: string;
			now: boolean;
			empty: boolean;
		}[];
		/** Height of the stage now and at its largest, in CSS pixels. */
		height: number;
		full: number;
		/** The days whose activities are on screen in the list. */
		here: { left: number; width: number } | null;
		itemOf: (id: string) => ActivityListItemDto | undefined;
		locale: string;
		/** A column was chosen, by its index in `columns`. */
		pick: (index: number) => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let drawn: Drawn[] = [];
	let from: Drawn[] = [];
	let started = 0;
	let frame = 0;
	let colors: ReturnType<typeof readColors> | undefined;
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const readColors = (element: Element) =>
		cssColors(element, {
			ride: '--color-activities-ride',
			run: '--color-activities-run',
			other: '--color-activities-other'
		});

	/** Room for the icon and value inside a block of a week. */
	const LABEL_PX = 44;
	const labelled = $derived(
		period.unit === 'week' && height >= full * 0.75
			? blocks.filter((block) => block.height * full > LABEL_PX)
			: []
	);

	function draw() {
		const pen = canvas?.getContext('2d');
		if (!canvas || !pen || !width || !full) return;
		colors ??= readColors(canvas);
		const ratio = Math.min(3, devicePixelRatio || 1);
		const [w, h] = [Math.round(width * ratio), Math.round(full * ratio)];
		if (canvas.width !== w) canvas.width = w;
		if (canvas.height !== h) canvas.height = h;
		pen.setTransform(ratio, 0, 0, ratio, 0, 0);
		pen.clearRect(0, 0, width, full);
		paint(pen, drawn, period.unit, { width, height, floor: full }, colors);
	}

	function move(now: number) {
		const t = Math.min(1, (now - started) / MOVE_MS);
		drawn = blend(from, blocks, t);
		draw();
		frame = t < 1 ? requestAnimationFrame(move) : 0;
	}

	$effect(() => {
		void blocks;
		untrack(() => {
			cancelAnimationFrame(frame);
			from = drawn;
			started = performance.now();
			if (!from.length || still()) {
				frame = 0;
				drawn = blend([], blocks, 1);
				draw();
			} else frame = requestAnimationFrame(move);
		});
	});
	$effect(() => {
		void [height, full, width];
		// While blocks move, the next frame draws them at the new height anyway.
		if (!frame) untrack(draw);
	});
	onMount(() => {
		const stop = onColorSchemeChange(() => {
			colors = undefined;
			draw();
		});
		return () => {
			stop();
			cancelAnimationFrame(frame);
		};
	});
</script>

<div class="stage" style:--full="{full}px" style:height="{height}px" bind:clientWidth={width}>
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	{#key `${period.unit} ${period.from}`}
		{#each labelled as block (block.id)}
			{@const item = itemOf(block.id)}
			{#if item}
				<span
					class="label"
					data-sport={sportColor(item.sport)}
					aria-hidden="true"
					style:left="{block.left * 100}%"
					style:width="{block.width * 100}%"
					style:bottom="{block.bottom * 100}%"
					style:height="{block.height * 100}%"
				>
					<SportIcon sport={item.sport} kind={item.kind} label="" />
					{mainValue(
						item.distanceM === null ? null : item.distanceM / 1000,
						activityMinutes(item),
						locale
					).replace(/ km$| /, '')}
				</span>
			{/if}
		{/each}
	{/key}
	<div class="floor"></div>
	{#if here}
		<div
			class="here"
			data-here
			style:left="{here.left * 100}%"
			style:width="{here.width * 100}%"
		></div>
	{/if}
	<div class="columns" class:weeks={period.unit === 'month'}>
		{#each columns as column, index (column.start)}
			<button
				type="button"
				class:now={column.now}
				style:flex-grow={column.count}
				disabled={column.empty}
				aria-label={column.name}
				onclick={() => pick(index)}
			>
				{column.label}
			</button>
		{/each}
	</div>
</div>

<style>
	.stage {
		position: relative;
		box-sizing: border-box;
	}
	canvas {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: var(--full);
		pointer-events: none;
	}
	.label {
		position: absolute;
		display: grid;
		place-content: center;
		justify-items: center;
		overflow: hidden;
		color: var(--color-activities-ink);
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.1;
		white-space: nowrap;
		animation: show 0.2s 0.3s both;
	}
	@keyframes show {
		from {
			opacity: 0;
		}
	}
	.floor {
		position: absolute;
		inset: auto 0 -2px;
		height: 2px;
		background: var(--color-border-strong);
	}
	/* The part of the period whose activities are in view in the list. */
	.here {
		position: absolute;
		bottom: -4px;
		height: 5px;
		min-width: 4px;
		border-radius: 3px;
		background: var(--color-text-strong);
		transition:
			left 0.2s,
			width 0.2s;
	}
	.columns {
		position: absolute;
		inset: 0 0 -28px;
		display: flex;
	}
	.columns button {
		flex: 1 1 0;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		min-width: 0;
		padding: 0;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--color-muted);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.45rem;
	}
	.weeks button {
		justify-content: flex-start;
		padding-left: 2px;
	}
	.columns button:hover:not(:disabled) {
		background: color-mix(in srgb, var(--color-text-strong) 6%, transparent);
	}
	.columns button:disabled {
		cursor: default;
	}
	.columns .now {
		color: var(--color-text-strong);
		font-weight: 800;
	}
</style>
