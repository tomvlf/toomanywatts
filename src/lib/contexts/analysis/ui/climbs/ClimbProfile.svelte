<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { TrackProfile } from '../../application/dto';
	import { GRADE_CLASSES, categoryColor, km, metres, percent } from './palette';

	type UPlot = import('uplot');
	type UPlotClass = typeof import('uplot');
	type UPlotData = import('uplot').AlignedData;

	/**
	 * Grade-coloured elevation profile on a uPlot canvas, with a hover readout and one
	 * bracket per detected climb. uPlot loads as a lazy chunk and the profile is capped,
	 * so low-power phones never pay for it up front.
	 */
	let {
		profile,
		selectedId = null,
		label = 'Elevation profile'
	}: { profile: TrackProfile; selectedId?: string | null; label?: string } =
		$props();

	let container: HTMLDivElement;
	let chart = $state<UPlot | undefined>();
	/** Hover readout: distance, altitude and local grade of the fix under the cursor. */
	let hover = $state('');

	/** The altitude of every profile point, filed into exactly one grade class. */
	function seriesData(): (number | null)[][] {
		const x: number[] = [];
		const byClass: (number | null)[][] = GRADE_CLASSES.map(() => []);
		for (const run of profile.runs) {
			run.distM.forEach((distance, i) => {
				const elevation = run.ele[i];
				const grade =
					i > 0 ? ((elevation - run.ele[i - 1]) / (distance - run.distM[i - 1])) * 100 : 0;
				const inClass = GRADE_CLASSES.findIndex((band) => grade < band.max);
				x.push(distance);
				GRADE_CLASSES.forEach((_, k) => byClass[k].push(k === inClass ? elevation : null));
			});
		}
		return [x, ...byClass];
	}

	/** Bracket overlays sit on the canvas, one per climb, coloured by its category. */
	let brackets = $derived(
		profile.climbs.map((climb) => ({
			...climb,
			selected: selectedId == null || climb.id === selectedId,
			from: profile.totalM > 0 ? (climb.startM / profile.totalM) * 100 : 0,
			width: profile.totalM > 0 ? ((climb.endM - climb.startM) / profile.totalM) * 100 : 0
		}))
	);

	/** Grade of the hovered fix against its measured predecessor inside the same run. */
	function localGrade(x: number, elevation: number) {
		for (const run of profile.runs) {
			const i = run.distM.indexOf(x);
			if (i > 0) return ((elevation - run.ele[i - 1]) / (x - run.distM[i - 1])) * 100;
		}
		return 0;
	}

	onMount(() => {
		let disposed = false;
		let plot: UPlot | undefined;
		const resize = () => plot?.setSize({ width: container.clientWidth || 600, height: 220 });
		window.addEventListener('resize', resize);
		void (async () => {
			// The published types use export=; the ESM build carries the class as its default.
			const { default: UPlot } = (await import('uplot')) as unknown as {
				default: UPlotClass;
			};
			if (disposed || !container.isConnected) return;
			plot = new UPlot(
				{
					width: container.clientWidth || 600,
					height: 220,
					legend: { show: false },
					cursor: { drag: { x: false, y: false } },
					axes: [
						{
							label: 'km',
							values: (_u: unknown, values: (number | undefined)[]) =>
								values.map((v) => (v == null ? '' : (v / 1000).toFixed(1)))
						},
						{ label: 'm', size: 44 }
					],
					series: [
						{},
						...GRADE_CLASSES.map((band) => ({
							label: band.label,
							stroke: band.color,
							width: 2,
							spanGaps: false,
							points: { show: false }
						}))
					],
					hooks: {
						setCursor: [
							(u: UPlot) => {
								const idx = u.cursor.idx;
								if (idx == null) {
									hover = '';
									return;
								}
								const x = u.data[0][idx] as number;
								const found =
									u.data
										.slice(1)
										.map((values) => values[idx])
										.find((value: number | null | undefined) => value != null) ?? null;
								hover =
									found == null
										? km(x)
										: `${km(x)} · ${metres(found)} · ${percent(localGrade(x, found))}`;
							}
						]
					}
				},
				seriesData() as unknown as UPlotData,
				container
			);
			chart = plot;
		})();
		return () => {
			disposed = true;
			window.removeEventListener('resize', resize);
			plot?.destroy();
		};
	});

	// A new selected track hands the chart a new profile without rebuilding it.
	$effect(() => {
		if (chart) chart.setData(seriesData() as unknown as UPlotData);
	});
</script>

<div class="profile">
	<div class="canvas" bind:this={container} role="img" aria-label={label}></div>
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
	}
	.canvas {
		width: 100%;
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
		box-shadow: 0 0 0 2px rgb(255 255 255 / 0.8);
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
