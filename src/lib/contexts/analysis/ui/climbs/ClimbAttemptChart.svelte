<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { ClimbAttemptDto } from '../../application/dto';

	type UPlot = import('uplot');
	type UPlotClass = typeof import('uplot');
	type UPlotData = import('uplot').AlignedData;

	/**
	 * Compact attempt overlay: one answer per chart, power or speed against distance.
	 * Profiles are binned to a 200-point canvas series and the newest five rides are shown
	 * to keep low-power hover and redraw work bounded.
	 */
	let { attempts }: { attempts: readonly ClimbAttemptDto[] } = $props();
	let metric = $state<'power' | 'speed'>('power');
	let container: HTMLDivElement;
	let chart = $state<UPlot | undefined>();
	let hover = $state('');
	const colors = ['#154fbf', '#168976', '#b35c00', '#7a2ea5', '#b5002a'];

	/** Bin each attempt onto a shared 200-distance grid; missing readings stay null. */
	function seriesData(): (number | null)[][] {
		const visible = [...attempts].sort((a, b) => b.dateMs - a.dateMs).slice(0, 5);
		const maxDistance = Math.max(
			1,
			...visible.map((attempt) => Math.max(0, ...attempt.profile.map((point) => point.distanceM)))
		);
		const binCount = 200;
		const x = Array.from({ length: binCount }, (_, i) => (maxDistance * i) / (binCount - 1));
		const series = visible.map((attempt) => {
			const points = [...attempt.profile].sort((a, b) => a.distanceM - b.distanceM);
			return x.map((distance) => {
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
		});
		return [x, ...series];
	}

	onMount(() => {
		let disposed = false;
		let plot: UPlot | undefined;
		const resize = () => plot?.setSize({ width: container.clientWidth || 600, height: 220 });
		window.addEventListener('resize', resize);
		void (async () => {
			const { default: UPlot } = (await import('uplot')) as unknown as {
				default: UPlotClass;
			};
			if (disposed || !container.isConnected) return;
			const visible = [...attempts].sort((a, b) => b.dateMs - a.dateMs).slice(0, 5);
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
								values.map((value) => (value == null ? '' : (value / 1000).toFixed(1)))
						},
						{ label: metric === 'power' ? 'W' : 'km/h', size: 44 }
					],
					series: [
						{},
						...visible.map((attempt, index) => ({
							label: attempt.dateMs > 0 ? new Date(attempt.dateMs).toLocaleDateString() : 'Ride',
							stroke: colors[index % colors.length],
							width: 2,
							points: { show: false },
							spanGaps: false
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
								const distance = u.data[0][idx] as number;
								const values = u.data
									.slice(1)
									.map((series, index) => {
										const value = series[idx];
										if (value == null) return null;
										const attempt = [...attempts].sort((a, b) => b.dateMs - a.dateMs)[index];
										const date =
											attempt?.dateMs > 0
												? new Date(attempt.dateMs).toLocaleDateString()
												: 'Ride';
										return `${date}: ${metric === 'power' ? `${Math.round(value)} W` : `${Number(value).toFixed(1)} km/h`}`;
									})
									.filter((value): value is string => value != null);
								hover = `${(distance / 1000).toFixed(2)} km${values.length ? ` · ${values.join(' · ')}` : ''}`;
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

	/** Rebuild only the bounded canvas series when the athlete switches metric. */
	$effect(() => {
		void metric;
		if (chart) chart.setData(seriesData() as unknown as UPlotData);
	});
</script>

<section aria-labelledby="attempt-profile-heading">
	<h2 id="attempt-profile-heading">Attempt profile overlay</h2>
	<div class="controls" role="group" aria-label="Overlay metric">
		<button type="button" aria-pressed={metric === 'power'} onclick={() => (metric = 'power')}>Power</button>
		<button type="button" aria-pressed={metric === 'speed'} onclick={() => (metric = 'speed')}>Speed</button>
	</div>
	<div class="canvas" bind:this={container} role="img" aria-label="{metric} by distance for recent climb attempts"></div>
	{#if hover}<p class="hover" role="status">{hover}</p>{:else}<p class="hover">Hover or focus the chart to inspect distance and attempts.</p>{/if}
</section>

<style>
	section {
		margin: 1.5rem 0;
	}
	.controls {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	.controls button {
		min-height: 48px;
	}
	.controls button[aria-pressed='false'] {
		background: #eef3fa;
		color: #1b2a41;
		border: 1px solid #aab9cd;
	}
	.canvas {
		width: 100%;
	}
	.hover {
		min-height: 1.4em;
		margin: 0.25rem 0;
	}
</style>
