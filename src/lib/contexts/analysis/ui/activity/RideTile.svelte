<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { cssColors, onColorSchemeChange } from '$lib/ui/css-color';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Land } from '../../application/queries/activity-streams';
	import type { RoutePlane } from '../../application/queries/route-spans';
	import SportIcon from '../athlete/SportIcon.svelte';
	import { MAP_COLORS, drawLand, drawRoute, placeRoute, routeSwatches } from './sheet-map';
	import type { SheetSeries } from './sheet-series';

	/**
	 * The last activity as the activity page draws it: its route by gradient on contour land made
	 * from its own altitudes, and never a map tile. Without a route, the sport on plain ground.
	 */
	let {
		href,
		when,
		size,
		sport,
		sportLabel,
		route = null,
		land = null
	}: {
		/** Where a tap goes. */
		href: string;
		/** The day, in words. */
		when: string;
		/** Its distance or time. */
		size: string;
		/** The sport. */
		sport: SportId;
		/** The name of the sport. */
		sportLabel: string;
		/** Undefined while it is being read, null when there is none. */
		route?: Readonly<{ series: SheetSeries; plane: RoutePlane }> | null | undefined;
		/** The land around the route; null when there is none. */
		land?: Land | null;
	} = $props();

	/** The room around the route, in pixels. */
	const PAD = { l: 22, r: 22, t: 12, b: 24 };
	/** The part of the page that holds the drawings. */
	let host = $state<HTMLElement>();
	/** The drawing of the land. */
	let ground = $state<HTMLCanvasElement>();
	/** The drawing of the route. */
	let track = $state<HTMLCanvasElement>();
	/** The width, in pixels. */
	let width = $state(0);
	/** The height, in pixels. */
	let height = $state(0);
	/** Raised when the scheme changes: a canvas does not follow CSS by itself. */
	let look = $state(0);
	$effect(() => onColorSchemeChange(() => look++));

	/** Where the route goes in the drawing. */
	const placement = $derived(
		route && width && height ? placeRoute(route.plane, width, height, PAD) : null
	);

	/** Makes a drawing sharp on this screen. */
	function prepare(target: HTMLCanvasElement) {
		const density = Math.min(2, devicePixelRatio || 1);
		target.width = Math.round(width * density);
		target.height = Math.round(height * density);
		const ctx = target.getContext('2d');
		ctx?.setTransform(density, 0, 0, density, 0, 0);
		return ctx;
	}
	$effect(() => {
		void look;
		const ctx = host && ground && placement && prepare(ground);
		if (ctx) drawLand(ctx, { width, height }, land, placement!, cssColors(host!, MAP_COLORS));
	});
	$effect(() => {
		void look;
		const ctx = host && track && placement && prepare(track);
		if (!ctx) return;
		drawRoute(ctx, {
			width,
			height,
			series: route!.series,
			plane: route!.plane,
			placement: placement!,
			swatches: routeSwatches(route!.series, 'grade'),
			range: null,
			names: [],
			colors: cssColors(host!, MAP_COLORS),
			font: getComputedStyle(host!).fontFamily
		});
	});
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the route resolves it -->
<a class="ride" {href}>
	<span
		class="map"
		aria-hidden="true"
		data-route={route ? (land ? 'land' : 'route') : 'none'}
		bind:this={host}
		bind:clientWidth={width}
		bind:clientHeight={height}
	>
		{#if route}
			<canvas bind:this={ground}></canvas>
			<canvas bind:this={track}></canvas>
		{:else if route === null}
			<SportIcon {sport} label={sportLabel} size={56} />
		{/if}
	</span>
	<span class="foot">
		<b><span class="visually-hidden">Last {sportLabel.toLowerCase()}: </span>{when}</b>
		<span>{size}</span>
	</span>
</a>

<style>
	.ride {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		height: 100%;
		border-radius: var(--tile-radius, 1.25rem);
		background: var(--color-sheet-land-1);
		color: var(--color-text);
		line-height: 1.4;
		text-decoration: none;
	}
	.ride:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.map {
		position: relative;
		flex: 1;
		display: grid;
		place-content: center;
		min-height: 0;
		color: var(--color-muted);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.foot {
		position: relative;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.25rem;
		margin-top: -0.75rem;
		padding: var(--ride-foot, 0.55rem 0.75rem 0.6rem);
		border-radius: 0.9rem 0.9rem 0 0;
		background: var(--color-surface);
		font-size: var(--ride-text, 0.9375rem);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.foot b {
		font-size: var(--ride-title, 1.0625rem);
		font-weight: 700;
		letter-spacing: -0.03em;
	}
</style>
