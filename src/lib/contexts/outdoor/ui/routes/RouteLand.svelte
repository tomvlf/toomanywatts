<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The picture of the Routes page: the chosen route as hills across the whole width, with the part to ride
in green and a flag at both ends of it. Without heights only the far hills stand there. The same facts are
in words beside it, so a screen reader skips the picture.
-->
<script lang="ts">
	import type { RouteShape } from '../../application/dto';
	import { landOf } from './land';

	/** What the page gives this picture. */
	let {
		shape,
		from,
		to,
		top
	}: {
		/** The hills; null when the route has no heights, or when there is no route. */
		shape: RouteShape | null;
		/** Where the part starts, as a share of the route from 0 to 1. */
		from: number;
		/** Where it ends, as a share. */
		to: number;
		/** Where the words above the hills end, in pixels from the top. */
		top: number;
	} = $props();

	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** On a wide screen the handles stand further from the edges. */
	const wide = $derived(w >= 700);
	/** The hills in this picture. */
	const land = $derived.by(() => {
		if (!shape || !w || !h) return null;
		const foot = wide ? 90 : 76;
		return landOf(shape.heights, {
			width: w,
			height: h,
			// The flags stand 30 px above the road and must stay clear of the words.
			top: Math.min(top + 34, h - foot - 40),
			foot,
			side: wide ? 40 : 20
		});
	});
	/** The last place of the drawing. */
	const last = $derived((shape?.heights.length ?? 1) - 1);
	/** The place where the part starts. */
	const a = $derived(Math.round(from * last));
	/** The place where it ends. */
	const b = $derived(Math.round(to * last));

	/** A flag that waves towards the middle, so it never leaves the picture. */
	const flag = (x: number, y: number) => {
		const s = x > w / 2 ? -1 : 1;
		return `M${x} ${y - 30}h${18 * s}l${-5 * s} 6 ${5 * s} 6h${-18 * s}z`;
	};
</script>

<div class="land" bind:clientWidth={w} bind:clientHeight={h}>
	{#if w && h}
		<svg viewBox="0 0 {w} {h}" aria-hidden="true">
			<path
				class="far"
				d="M0 {h}V{h * 0.66}Q{w * 0.22} {h * 0.5} {w * 0.45} {h * 0.64}T{w} {h * 0.56}V{h}Z"
			/>
			{#if land}
				<path
					class="rest"
					d="M0 {h}V{land.y(0)}H{land.x(0)}V{h}ZM{land.x(last)} {h}V{land.y(last)}H{w}V{h}Z"
				/>
				<path class="rest" d={land.area(0, last)} />
				<path class="ground" d={land.area(a, b)} />
				{#each [a, b] as place, i (i)}
					<path class="pole" d="M{land.x(place)} {land.y(place)}v-30" />
					<path class:finish={!!i} class:start={!i} d={flag(land.x(place), land.y(place))} />
				{/each}
			{/if}
		</svg>
	{/if}
</div>

<style>
	.land {
		position: absolute;
		inset: 0;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.far {
		fill: var(--poster-route-far);
	}
	.rest {
		fill: var(--poster-route-rest);
	}
	.ground {
		fill: var(--poster-route-ground-3);
	}
	.pole {
		stroke: var(--poster-route-ink);
		stroke-width: 2.5;
	}
	.start {
		fill: var(--poster-paper);
	}
	.finish {
		fill: var(--poster-route-flag);
	}
</style>
